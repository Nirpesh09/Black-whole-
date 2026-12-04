// Server-only Daytona sandbox provider — the second cloud-computer backend for
// Black Whole's agents (normal, super and game), behind the same Sbx-shaped
// session the E2B module defines in agent-sandbox.server.ts.
//
// Why a second backend: E2B is the primary machine runner. When E2B is not
// configured or cannot start a machine, acquireSandbox() in
// agent-sandbox.server.ts falls back here automatically, so a run keeps going
// instead of failing. Every agent reaches Daytona through that single choke
// point — no agent code needed to change.
//
// Reads DAYTONA_API_KEY from the environment (Lovable secret). Uses the
// official @daytonaio/sdk, dynamically imported so a missing install fails
// with a truthful error instead of breaking the whole server bundle.
import { SandboxUnavailableError } from "./agent-sandbox.server";
import type { SandboxSession } from "./agent-sandbox.server";

const DAYTONA_API_URL = "https://app.daytona.io/api";
const SANDBOX_TTL_MINUTES = 30;
const CONTROL_TIMEOUT_MS = 45_000;
const PROJECT_ROOT = "/home/user/project";

// Structural types for the slice of the Daytona SDK this module uses.
// Declared locally (same pattern as agent-sandbox.server.ts) so the compiler
// stays honest without coupling to the SDK's generics.
type DaytonaFileEntry = { name: string; isDir: boolean; path?: string };
type DaytonaSandboxHandle = {
  id: string;
  state?: string;
  process: {
    executeCommand: (
      command: string,
      cwd?: string,
      env?: Record<string, string>,
      timeout?: number,
    ) => Promise<{ exitCode: number; result: string }>;
  };
  fs: {
    createFolder: (path: string, mode: string) => Promise<unknown>;
    uploadFile: (file: Buffer, remotePath: string, timeout?: number) => Promise<unknown>;
    downloadFile: (remotePath: string, timeout?: number) => Promise<Buffer>;
    listFiles: (path: string) => Promise<DaytonaFileEntry[]>;
  };
  getPreviewLink: (port: number) => Promise<{ url: string; token?: string }>;
  setAutostopInterval: (minutes: number) => Promise<unknown>;
  delete: () => Promise<unknown>;
};
type DaytonaClient = {
  create: (params?: unknown, options?: unknown) => Promise<DaytonaSandboxHandle>;
  list: (query?: unknown) => AsyncIterableIterator<DaytonaSandboxHandle>;
  get: (id: string) => Promise<DaytonaSandboxHandle>;
};

function daytonaKey(): string {
  const key = (globalThis as { process?: { env: Record<string, string | undefined> } }).process
    ?.env["DAYTONA_API_KEY"];
  if (!key) {
    throw new SandboxUnavailableError(
      "The Daytona machine runner is not configured (DAYTONA_API_KEY is missing), so no command was executed and no output was invented.",
      "not-configured",
    );
  }
  return key;
}

async function loadDaytona(): Promise<DaytonaClient> {
  const key = daytonaKey();
  let mod: unknown;
  try {
    mod = await import("@daytonaio/sdk");
  } catch {
    throw new SandboxUnavailableError(
      "The Daytona SDK (@daytonaio/sdk) is not installed, so no Daytona machine could be started.",
      "create-failed",
    );
  }
  const Daytona = (mod as { Daytona: new (config: unknown) => DaytonaClient }).Daytona;
  return new Daytona({ apiKey: key, apiUrl: DAYTONA_API_URL });
}

/** Race a control-plane call against a deadline; a hung call falls through. */
async function withDeadline<T>(work: Promise<T>, onTimeout: () => T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(onTimeout()), CONTROL_TIMEOUT_MS);
  });
  const wrapped = (async () => {
    try {
      return await work;
    } finally {
      if (timer) clearTimeout(timer);
    }
  })();
  return Promise.race([wrapped, deadline]);
}

function labelsFor(projectId: string, userId: string, surface?: string): Record<string, string> {
  return {
    projectId,
    userId,
    surface: surface ?? "project-agent",
    managedBy: "blackwhole-agent",
  };
}

/**
 * Detach a long-lived command (a dev/preview server) so it survives the
 * synchronous executeCommand call. Daytona's toolbox has no background
 * option — an un-detached server would block until its timeout and then be
 * killed, so `background: true` was silently a no-op and no server could
 * ever start on this backend. The nohup pattern is the one
 * superagent-browser.server.ts already uses for its browser server.
 * Output goes to a per-process log file so a dead server stays diagnosable.
 */
export function detachCommand(command: string): string {
  return `mkdir -p /home/user/.blackhole; nohup ${command} > /home/user/.blackhole/bg-$$.log 2>&1 < /dev/null & echo "detached:$!"`;
}

/**
 * E2B-SDK-shaped handle over a Daytona sandbox. Satisfies the Sbx structural
 * type in agent-sandbox.server.ts, so every existing caller (acquire, sync,
 * run, read, list, preview URL, describe, reset) works unchanged.
 */
class DaytonaSbx {
  readonly sandboxId: string;
  private readonly handle: DaytonaSandboxHandle;

  constructor(handle: DaytonaSandboxHandle) {
    this.handle = handle;
    this.sandboxId = handle.id;
  }

  async setTimeout(ms: number): Promise<unknown> {
    const minutes = Math.max(1, Math.round(ms / 60000));
    return this.handle.setAutostopInterval(minutes).catch(() => undefined);
  }

  async kill(): Promise<unknown> {
    return this.handle.delete().catch(() => undefined);
  }

  async getHost(port: number): Promise<string> {
    const link = await this.handle.getPreviewLink(port);
    return link.url;
  }

  files = {
    makeDir: async (path: string): Promise<unknown> => {
      await this.handle.fs.createFolder(path, "755").catch(() => undefined);
      return undefined;
    },
    write: async (path: string, content: string): Promise<unknown> => {
      await this.handle.fs.uploadFile(Buffer.from(content, "utf8"), path);
      return undefined;
    },
    read: async (path: string): Promise<string> => {
      const buf = await this.handle.fs.downloadFile(path);
      return buf.toString("utf8");
    },
    list: async (path: string): Promise<{ name: string; path?: string; type: "file" | "dir" }[]> => {
      const entries = await this.handle.fs.listFiles(path);
      return (entries ?? []).map((e) => ({
        name: e.name,
        path: e.path,
        type: e.isDir ? ("dir" as const) : ("file" as const),
      }));
    },
    exists: async (path: string): Promise<boolean> => {
      const clean = path.replace(/\/+$/, "") || "/";
      const parent = clean.includes("/")
        ? clean.slice(0, clean.lastIndexOf("/")) || "/"
        : "/";
      const base = clean.slice(clean.lastIndexOf("/") + 1);
      try {
        const entries = await this.handle.fs.listFiles(parent);
        return (entries ?? []).some((e) => e.name === base);
      } catch {
        return false;
      }
    },
  };

  commands = {
    run: async (
      command: string,
      options?: { cwd?: string; timeoutMs?: number; background?: boolean; onStdout?: (chunk: string) => void; onStderr?: (chunk: string) => void },
    ): Promise<{ exitCode: number; stdout?: string; stderr?: string }> => {
      // Daytona's toolbox merges stdout+stderr into one result string.
      // It also has no background option: a server started here must be
      // detached in the shell itself, or executeCommand blocks until the
      // timeout and the server is killed with it.
      const effectiveCommand = options?.background ? detachCommand(command) : command;
      const timeoutSec = Math.max(1, Math.ceil((options?.timeoutMs ?? 120_000) / 1000));
      const res = await this.handle.process.executeCommand(
        effectiveCommand,
        options?.cwd ?? PROJECT_ROOT,
        undefined,
        timeoutSec,
      );
      const out = res?.result ?? "";
      if (out && options?.onStdout) options.onStdout(out);
      return { exitCode: typeof res?.exitCode === "number" ? res.exitCode : 0, stdout: out, stderr: "" };
    },
  };
};

/** Acquire this project's Daytona machine, reusing a warm one when available. */
export async function acquireDaytonaSandbox(opts: {
  projectId: string;
  userId: string;
  surface?: string;
}): Promise<SandboxSession> {
  const client = await loadDaytona();
  const labels = labelsFor(opts.projectId, opts.userId, opts.surface);

  // 1. Reuse a warm machine so installs and caches persist.
  try {
    const running: DaytonaSandboxHandle[] = [];
    const iter = await withDeadline(
      (async () => {
        const found: DaytonaSandboxHandle[] = [];
        for await (const sb of client.list({ labels })) {
          if (sb.state === "started") found.push(sb);
          if (found.length > 0) break;
        }
        return found;
      })(),
      () => [] as DaytonaSandboxHandle[],
    );
    for (const sb of iter) running.push(sb);
    const warm = running[0];
    if (warm) {
      const sbx = new DaytonaSbx(warm);
      await sbx.setTimeout(SANDBOX_TTL_MINUTES * 60000).catch(() => undefined);
      return { sandbox: sbx, sandboxId: warm.id, reused: true, synced: false };
    }
  } catch (err) {
    if (err instanceof SandboxUnavailableError && err.reason === "not-configured") throw err;
    // A dead or unreachable warm machine is not an error — fall through.
  }

  // 2. Otherwise spin up a fresh one.
  try {
    const handle = await withDeadline(
      client.create(
        { labels, autoStopInterval: SANDBOX_TTL_MINUTES },
        { timeout: 90 },
      ),
      () => {
        throw new SandboxUnavailableError(
          `Starting a Daytona machine did not answer within ${CONTROL_TIMEOUT_MS / 1000}s — the run was stopped instead of waiting forever.`,
          "create-failed",
        );
      },
    );
    const sbx = new DaytonaSbx(handle);
    // Prove the machine actually runs commands before handing it to the agent.
    await withDeadline(sbx.commands.run("true", { timeoutMs: 30_000 }), () => {
      throw new SandboxUnavailableError(
        "The new Daytona machine never answered its first command.",
        "create-failed",
      );
    });
    return { sandbox: sbx, sandboxId: handle.id, reused: false, synced: false };
  } catch (err) {
    if (err instanceof SandboxUnavailableError) throw err;
    const message = err instanceof Error ? err.message : String(err);
    throw new SandboxUnavailableError(
      `Could not start a Daytona machine: ${message}`,
      "create-failed",
    );
  }
}

/** Delete one Daytona machine. Best-effort: never throws. */
export async function deleteDaytonaSandbox(sandboxId: string): Promise<boolean> {
  try {
    const client = await loadDaytona();
    const handle = await client.get(sandboxId);
    await handle.delete();
    return true;
  } catch {
    return false;
  }
}

/**
 * Delete every Daytona machine labelled for this project+user. Used by the
 * reset path in agent-sandbox.server.ts. Returns the kill count; never throws.
 */
export async function deleteDaytonaSandboxesForProject(
  projectId: string,
  userId: string,
): Promise<number> {
  try {
    const client = await loadDaytona();
    const labels = labelsFor(projectId, userId);
    let killed = 0;
    for await (const sb of client.list({ labels })) {
      try {
        await sb.delete();
        killed += 1;
      } catch {
        // Keep going; one stubborn machine must not block the rest.
      }
    }
    return killed;
  } catch {
    return 0;
  }
}
