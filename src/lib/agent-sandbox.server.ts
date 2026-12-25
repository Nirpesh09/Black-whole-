// The agent's real machine.
//
// Before this, every command the project agent ran created a fresh sandbox and
// killed it on the way out — and killed it on *failure* too, which destroyed the
// warm machine at the exact moment a debug loop needed it. That is why installs
// never seemed to stick and why the agent could not behave like a real engineer:
// there was no persistent workspace to engineer in.
//
// This module owns ONE warm machine per project, for the whole run and across
// runs. Files, node_modules, caches, background dev servers and the working
// directory all survive between tool calls, so the agent can do what a real
// coding agent does: install → build → read the real error → fix → rebuild.
//
// Server-only. Callers must authorise the user before calling anything here.

const PROJECT_ROOT = "/home/user/project";

/** How long an idle machine stays alive. Refreshed on every use. */
export const SANDBOX_TTL_MS = 30 * 60_000;
/** Ceiling for a single foreground command. */
export const COMMAND_TIMEOUT_MS = 120_000;
/** Installs and builds are slow; they get their own budget. */
export const INSTALL_TIMEOUT_MS = 600_000;
/** Dev servers run until stopped, so they are launched detached. */
export const DEV_SERVER_TIMEOUT_MS = 15 * 60_000;
/**
 * Ceiling for E2B control-plane calls (listing warm machines, connecting,
 * creating). None of them had a timeout before, so one hung control call froze
 * the whole run — the agent sat "thinking" forever with no error. A control
 * call that cannot answer in 45s never will; the run fails honestly instead.
 */
export const CONTROL_TIMEOUT_MS = 45_000;

/**
 * Race a promise against a hard deadline. The losing timer is cleared when the
 * promise settles; when the deadline wins, `onTimeout` decides what the caller
 * sees (fall through to create, or an honest SandboxUnavailableError).
 */
function withDeadline<T>(promise: Promise<T>, onTimeout: () => T | Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      Promise.resolve().then(onTimeout).then(resolve, reject);
    }, CONTROL_TIMEOUT_MS);
  });
  const wrapped = promise.then(
    (value) => {
      if (timer) clearTimeout(timer);
      return value;
    },
    (err) => {
      if (timer) clearTimeout(timer);
      throw err;
    },
  );
  return Promise.race([wrapped, deadline]);
}

export const WORKSPACE_HOSTS = [
  "registry.npmjs.org",
  "registry.yarnpkg.com",
  "github.com",
  "objects.githubusercontent.com",
  "api.github.com",
  "raw.githubusercontent.com",
  "codeload.github.com",
  "pypi.org",
  "files.pythonhosted.org",
  "deb.debian.org",
  "nodejs.org",
];

// Structural type for the slice of the E2B SDK this module uses. Declaring it
// locally keeps the compiler honest without coupling to the SDK's generics, and
// every optional member is guarded at runtime because SDK versions differ.
type SbxFileEntry = { name: string; path?: string; type?: "file" | "dir" };
type SbxCommandResult = { exitCode: number; stdout?: string; stderr?: string };
type Sbx = {
  sandboxId: string;
  setTimeout: (ms: number) => Promise<unknown>;
  kill: () => Promise<unknown>;
  getHost?: (port: number) => string | Promise<string>;
  files: {
    makeDir: (path: string) => Promise<unknown>;
    write: (path: string, content: string) => Promise<unknown>;
    read?: (path: string) => Promise<string>;
    list?: (path: string) => Promise<SbxFileEntry[]>;
    exists?: (path: string) => Promise<boolean>;
  };
  commands: {
    run: (
      command: string,
      options?: {
        cwd?: string;
        timeoutMs?: number;
        background?: boolean;
        onStdout?: (chunk: string) => void;
        onStderr?: (chunk: string) => void;
      },
    ) => Promise<SbxCommandResult>;
  };
};

export type SandboxSession = {
  sandbox: Sbx;
  sandboxId: string;
  /** True when an existing warm machine was reused instead of created. */
  reused: boolean;
  /** True when the project files were pushed into the machine on this acquire. */
  synced: boolean;
};

export type CommandResult = {
  command: string;
  cwd: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  reusedMachine: boolean;
  truncated: boolean;
  summary: string;
};

/** Raised when the machine cannot be provided, with a reason a user can act on. */
export class SandboxUnavailableError extends Error {
  readonly reason: "not-configured" | "create-failed" | "unknown";

  // Written out explicitly rather than as a TS parameter property: parameter
  // properties are not supported by strip-only TypeScript loaders.
  constructor(message: string, reason: "not-configured" | "create-failed" | "unknown") {
    super(message);
    this.name = "SandboxUnavailableError";
    this.reason = reason;
  }
}

function apiKey(): string {
  const key = (globalThis as { process?: { env: Record<string, string | undefined> } }).process
    ?.env["E2B_API_KEY"];
  if (!key) {
    throw new SandboxUnavailableError(
      "The isolated machine runner is not configured (E2B_API_KEY is missing), so no command was executed and no output was invented.",
      "not-configured",
    );
  }
  return key;
}

/** Secrets must never travel from a machine back into a model prompt or the UI. */
export function redactSecrets(value: string): string {
  return value.replace(
    /(sk-|sb_secret_|sb_publishable_|ghp_|gho_|github_pat_|xox[baprs]-|eyJ)[A-Za-z0-9._-]{12,}/g,
    "$1[redacted]",
  );
}

const MAX_OUTPUT_BYTES = 200_000;

function appendLimited(current: string, chunk: string): { text: string; truncated: boolean } {
  if (current.length >= MAX_OUTPUT_BYTES) return { text: current, truncated: true };
  const next = current + chunk;
  if (next.length <= MAX_OUTPUT_BYTES) return { text: next, truncated: false };
  return { text: next.slice(0, MAX_OUTPUT_BYTES), truncated: true };
}

/** Keeps the head and the tail — the tail is where the actual error lives. */
export function tailOutput(text: string, maxLines = 200): string {
  const lines = text.split("\n");
  if (lines.length <= maxLines) return text;
  const head = lines.slice(0, 12);
  const tail = lines.slice(-maxLines);
  return [
    ...head,
    `\n… ${lines.length - head.length - tail.length} line(s) omitted …\n`,
    ...tail,
  ].join("\n");
}

async function loadSdk() {
  const mod = (await import("@e2b/code-interpreter")) as unknown as {
    Sandbox: {
      create: (opts: unknown) => Promise<Sbx>;
      connect: (id: string, opts: unknown) => Promise<Sbx>;
      list: (opts: unknown) => { nextItems: () => Promise<{ sandboxId: string }[]> };
    };
  };
  return mod.Sandbox;
}

/**
 * Acquire this project's machine, reusing the warm one whenever it is still
 * alive. The caller decides whether files need syncing; acquiring never
 * overwrites the workspace on its own, because that would destroy anything the
 * agent scaffolded or installed during the run.
 */
async function acquireE2BSandbox(opts: {
  projectId: string;
  userId: string;
  surface?: string;
}): Promise<SandboxSession> {
  const key = apiKey();
  const Sandbox = await loadSdk();
  const metadata = {
    projectId: opts.projectId,
    userId: opts.userId,
    surface: opts.surface ?? "project-agent",
  };

  // 1. Reuse a warm machine. This is what makes installs and caches persist.
  //    Every control call here is raced against a deadline: a hung list or
  //    connect used to freeze the run forever; now it falls through to create.
  try {
    const running = await withDeadline(
      Sandbox.list({
        apiKey: key,
        query: { metadata, state: ["running"] },
      }).nextItems(),
      () => [] as { sandboxId: string }[],
    );
    const warm = running[0];
    if (warm?.sandboxId) {
      const sandbox = await withDeadline(Sandbox.connect(warm.sandboxId, { apiKey: key }), () => {
        throw new SandboxUnavailableError(
          `Connecting to the warm machine ${warm.sandboxId} timed out after ${CONTROL_TIMEOUT_MS / 1000}s — a fresh machine will be created instead.`,
          "create-failed",
        );
      });
      await sandbox.setTimeout(SANDBOX_TTL_MS).catch(() => undefined);
      return { sandbox, sandboxId: warm.sandboxId, reused: true, synced: false };
    }
  } catch (err) {
    if (err instanceof SandboxUnavailableError && err.reason === "not-configured") throw err;
    // A dead, unreachable or timed-out warm machine is not an error — fall
    // through to create.
  }

  // 2. Otherwise spin up a fresh one, network-limited to package registries.
  try {
    const sandbox = await withDeadline(
      Sandbox.create({
        apiKey: key,
        timeoutMs: SANDBOX_TTL_MS,
        metadata,
        network: {
          allowOut: WORKSPACE_HOSTS,
          denyOut: ({ allTraffic }: { allTraffic: string }) => [allTraffic],
          allowPublicTraffic: false,
        },
      }),
      () => {
        throw new SandboxUnavailableError(
          `Starting a fresh machine did not answer within ${CONTROL_TIMEOUT_MS / 1000}s — the run was stopped instead of waiting forever.`,
          "create-failed",
        );
      },
    );
    await sandbox.files.makeDir(PROJECT_ROOT).catch(() => undefined);
    return { sandbox, sandboxId: sandbox.sandboxId, reused: false, synced: false };
  } catch (err) {
    if (err instanceof SandboxUnavailableError) throw err;
    const message = err instanceof Error ? err.message : String(err);
    throw new SandboxUnavailableError(
      `Could not start an isolated machine: ${message}`,
      "create-failed",
    );
  }
}

/**
 * Acquire this project's machine for any agent (normal, super, game).
 *
 * Tries E2B first (the primary runner, unchanged behaviour), then falls back
 * to Daytona automatically when E2B is not configured or cannot start a
 * machine. The Daytona session satisfies the same Sbx-shaped contract, so
 * every caller works without changes. Only when BOTH backends fail does the
 * run see an error — and it names both causes honestly.
 */
export async function acquireSandbox(opts: {
  projectId: string;
  userId: string;
  surface?: string;
}): Promise<SandboxSession> {
  let e2bError: unknown = null;
  try {
    return await acquireE2BSandbox(opts);
  } catch (err) {
    e2bError = err;
    if (!(err instanceof SandboxUnavailableError)) throw err;
    // Fall through to Daytona below.
  }
  try {
    const { acquireDaytonaSandbox } = await import("./daytona-sandbox.server");
    return await acquireDaytonaSandbox(opts);
  } catch (dayErr) {
    const e2bMissing =
      e2bError instanceof SandboxUnavailableError && e2bError.reason === "not-configured";
    const dayMissing =
      dayErr instanceof SandboxUnavailableError && dayErr.reason === "not-configured";
    if (e2bMissing && dayMissing) {
      throw new SandboxUnavailableError(
        "No isolated machine is configured (E2B_API_KEY and DAYTONA_API_KEY are both missing), so no command was executed and no output was invented.",
        "not-configured",
      );
    }
    const e2bMsg = e2bError instanceof Error ? e2bError.message : String(e2bError);
    const dayMsg = dayErr instanceof Error ? dayErr.message : String(dayErr);
    throw new SandboxUnavailableError(
      `Could not start an isolated machine: E2B failed (${e2bMsg}); Daytona failed (${dayMsg}).`,
      "create-failed",
    );
  }
}

/**
 * Push the project's real files into the machine. Called once per run, before
 * the first command — never before every command, which used to clobber
 * anything the agent had created inside the sandbox.
 */
export async function syncWorkspace(
  sandbox: Sbx,
  files: { path: string; content: string }[],
): Promise<{ written: number }> {
  await sandbox.files.makeDir(PROJECT_ROOT).catch(() => undefined);
  let written = 0;
  const prepared = new Set<string>();
  for (const file of files) {
    const safe = safeRelativePath(file.path);
    if (!safe) continue;
    const segments = safe.split("/").slice(0, -1);
    let parent = PROJECT_ROOT;
    // Some SDKs do not create missing parent directories implicitly.
    // Create every ancestor in order, once per sync.
    for (const segment of segments) {
      parent += "/" + segment;
      if (prepared.has(parent)) continue;
      try {
        await sandbox.files.makeDir(parent);
      } catch (error) {
        if (!sandbox.files.exists || !(await sandbox.files.exists(parent))) throw error;
      }
      prepared.add(parent);
    }
    await sandbox.files.write(`${PROJECT_ROOT}/${safe}`, file.content);
    written += 1;
  }
  return { written };
}

/**
 * Run one real command on the project's machine and return exactly what
 * happened. A non-zero exit is a normal result, not an exception: the agent
 * needs the real stderr to debug, and the machine must survive the failure.
 */
export async function runInSandbox(opts: {
  session: SandboxSession;
  command: string;
  cwd?: string;
  timeoutMs?: number;
}): Promise<CommandResult> {
  const { session, command } = opts;
  const cwd = resolveCwd(opts.cwd);
  const timeoutMs = opts.timeoutMs ?? COMMAND_TIMEOUT_MS;
  const started = Date.now();

  let stdout = "";
  let stderr = "";
  let truncated = false;

  const collect = (chunk: string, stream: "out" | "err") => {
    const target = stream === "out" ? stdout : stderr;
    const next = appendLimited(target, chunk);
    if (stream === "out") stdout = next.text;
    else stderr = next.text;
    truncated = truncated || next.truncated;
  };

  let exitCode: number;
  try {
    const result = await session.sandbox.commands.run(command, {
      cwd,
      timeoutMs,
      onStdout: (chunk: string) => collect(chunk, "out"),
      onStderr: (chunk: string) => collect(chunk, "err"),
    });
    exitCode = typeof result?.exitCode === "number" ? result.exitCode : 0;
    if (!stdout && result?.stdout) stdout = result.stdout;
    if (!stderr && result?.stderr) stderr = result.stderr;
  } catch (err) {
    // The SDK throws for non-zero exits on some versions; recover the real code
    // and output instead of losing the diagnostic the agent needs.
    const shaped = err as { exitCode?: number; stdout?: string; stderr?: string; message?: string };
    if (typeof shaped?.exitCode === "number") {
      exitCode = shaped.exitCode;
      stdout = stdout || shaped.stdout || "";
      stderr = stderr || shaped.stderr || "";
    } else {
      // A genuine infrastructure failure. The machine is deliberately NOT killed
      // so the next call can reuse whatever state survived.
      exitCode = -1;
      stderr = stderr || (shaped?.message ?? String(err));
    }
  }

  const durationMs = Date.now() - started;
  stdout = redactSecrets(stdout);
  stderr = redactSecrets(stderr);

  return {
    command,
    cwd,
    stdout: tailOutput(stdout),
    stderr: tailOutput(stderr),
    exitCode,
    durationMs,
    reusedMachine: session.reused,
    truncated,
    summary:
      exitCode === 0
        ? `Ran \`${command}\` — exit 0 in ${(durationMs / 1000).toFixed(1)}s.`
        : `Ran \`${command}\` — FAILED with exit ${exitCode} in ${(durationMs / 1000).toFixed(1)}s.`,
  };
}

/**
 * Resolve a caller-supplied cwd safely inside the project root.
 *
 * Traversal segments are dropped rather than string-stripped, so `../../etc`
 * cannot escape the root and the result is still a clean, readable path.
 */
export function resolveCwd(cwd?: string | null): string {
  if (!cwd) return PROJECT_ROOT;
  const clean = cwd
    .split("/")
    .filter((seg) => seg.length > 0 && !/^\.+$/.test(seg))
    .join("/");
  if (!clean) return PROJECT_ROOT;
  return `${PROJECT_ROOT}/${clean}`;
}

/**
 * Resolve any caller-supplied path (absolute or relative) inside the
 * project root. Security (warning, 2026-12-03): the old readSandboxFile
 * used an absolute path verbatim, so the build agent — whose `path`
 * comes from model tool input, which a user prompt can steer — could
 * read files OUTSIDE the project on the machine (other projects'
 * files, system files). Absolute paths are now treated as relative to
 * the project root, exactly like relative ones, so nothing can escape.
 */
export function resolveSandboxPath(path: string): string {
  return resolveCwd(path);
}

/** The same containment applied to a project-relative file path. */
export function safeRelativePath(path: string): string {
  return path
    .split("/")
    .filter((seg) => seg.length > 0 && !/^\.+$/.test(seg))
    .join("/");
}

export function projectRoot(): string {
  return PROJECT_ROOT;
}

/**
 * POSIX single-quote a value for the sandbox shell. Security (warning,
 * 2026-12-03): the old fallback commands used ${JSON.stringify(abs)} —
 * double quotes still allow `$(...)` and backtick substitution, so a
 * crafted path could run commands inside the sandbox. Single quotes
 * allow no substitution at all.
 */
function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/** Read a file that lives on the machine (build output, generated assets). */
export async function readSandboxFile(
  sandbox: Sbx,
  path: string,
  maxBytes = 60_000,
): Promise<
  { path: string; content: string; truncated: boolean } | { path: string; error: string }
> {
  const abs = resolveSandboxPath(path);
  if (typeof sandbox.files.read !== "function") {
    const res = await runInSandbox({
      session: { sandbox, sandboxId: sandbox.sandboxId, reused: true, synced: false },
      command: `head -c ${maxBytes} ${shellQuote(abs)}`,
    });
    if (res.exitCode !== 0) return { path: abs, error: res.stderr || `Could not read ${abs}.` };
    return { path: abs, content: res.stdout, truncated: res.truncated };
  }
  try {
    const content = await sandbox.files.read(abs);
    return {
      path: abs,
      content: content.slice(0, maxBytes),
      truncated: content.length > maxBytes,
    };
  } catch (err) {
    return { path: abs, error: err instanceof Error ? err.message : String(err) };
  }
}

/** List a directory on the machine, so the user can see the real workspace. */
export async function listSandboxDir(
  sandbox: Sbx,
  dir?: string,
): Promise<
  | { path: string; entries: { name: string; type: "file" | "dir" }[] }
  | { path: string; error: string }
> {
  const abs = resolveCwd(dir);
  if (typeof sandbox.files.list === "function") {
    try {
      const entries = await sandbox.files.list(abs);
      return {
        path: abs,
        entries: (entries ?? []).map((e) => ({
          name: e.name,
          type: e.type === "dir" ? "dir" : "file",
        })),
      };
    } catch {
      // Fall through to the shell listing below.
    }
  }
  const res = await runInSandbox({
    session: { sandbox, sandboxId: sandbox.sandboxId, reused: true, synced: false },
    command: `ls -1Ap ${shellQuote(abs)} 2>/dev/null`,
  });
  if (res.exitCode !== 0) return { path: abs, error: res.stderr || `Could not list ${abs}.` };
  return {
    path: abs,
    entries: res.stdout
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((name) => ({
        name: name.replace(/\/$/, ""),
        type: name.endsWith("/") ? ("dir" as const) : ("file" as const),
      })),
  };
}

/** Public URL for a port listening inside the machine, when the SDK supports it. */
export async function sandboxHostUrl(sandbox: Sbx, port: number): Promise<string | null> {
  if (typeof sandbox.getHost !== "function") return null;
  try {
    const host = await sandbox.getHost(port);
    if (!host) return null;
    return /^https?:\/\//.test(host) ? host : `https://${host}`;
  } catch {
    return null;
  }
}

/**
 * Explicitly tear the machine down. Only ever called when the user asks for a
 * reset — never on a failed command.
 */
export async function resetSandbox(opts: {
  projectId: string;
  userId: string;
}): Promise<{ killed: boolean; detail: string }> {
  // Best-effort: also tear down any Daytona machines for this project, so a
  // reset does not leave the fallback backend's machines running. Never
  // throws; the E2B result below is the contract.
  let daytonaNote = "";
  try {
    const { deleteDaytonaSandboxesForProject } = await import("./daytona-sandbox.server");
    const n = await deleteDaytonaSandboxesForProject(opts.projectId, opts.userId);
    if (n > 0) daytonaNote = ` ${n} Daytona machine(s) also stopped.`;
  } catch {
    // Best-effort only.
  }
  const withDaytona = (detail: string) => `${detail}${daytonaNote}`;
  try {
    const key = apiKey();
    const Sandbox = await loadSdk();
    const running = await withDeadline(
      Sandbox.list({
        apiKey: key,
        query: {
          metadata: { projectId: opts.projectId, userId: opts.userId },
          state: ["running"],
        },
      }).nextItems(),
      () => {
        throw new Error(
          `Listing machines did not answer within ${CONTROL_TIMEOUT_MS / 1000}s — the reset was abandoned instead of waiting forever.`,
        );
      },
    );
    if (!running[0])
      return { killed: false, detail: withDaytona("No machine was running for this project.") };
    const sandbox = await withDeadline(
      Sandbox.connect(running[0].sandboxId, { apiKey: key }),
      () => {
        throw new Error(
          `Connecting to machine ${running[0].sandboxId} timed out after ${CONTROL_TIMEOUT_MS / 1000}s — the reset was abandoned.`,
        );
      },
    );
    await sandbox.kill().catch(() => false);
    return {
      killed: true,
      detail: withDaytona(`Machine ${running[0].sandboxId} was stopped and its disk discarded.`),
    };
  } catch (err) {
    if (err instanceof SandboxUnavailableError) throw err;
    return {
      killed: false,
      detail: withDaytona(err instanceof Error ? err.message : String(err)),
    };
  }
}

/**
 * Truthful machine status for the UI and for the model. Nothing here is
 * invented: every field comes from a real command or a real SDK call.
 */
export async function describeSandbox(session: SandboxSession): Promise<{
  sandboxId: string;
  reused: boolean;
  root: string;
  node?: string;
  python?: string;
  packages?: string[];
  listening?: { port: number; url: string | null }[];
  error?: string;
}> {
  const base = { sandboxId: session.sandboxId, reused: session.reused, root: PROJECT_ROOT };
  const probe = await runInSandbox({
    session,
    command: [
      "node -v 2>/dev/null || true",
      "python3 -V 2>/dev/null || true",
      "ls -1 node_modules 2>/dev/null | head -40 || true",
    ].join(" && echo '---' && "),
    timeoutMs: 30_000,
  });
  if (probe.exitCode !== 0 && !probe.stdout) return { ...base, error: probe.stderr };
  const [nodeLine, pythonLine, ...rest] = probe.stdout.split("---").map((s) => s.trim());
  return {
    ...base,
    node: (nodeLine ?? "").split("\n")[0]?.trim() || undefined,
    python: (pythonLine ?? "").split("\n")[0]?.trim() || undefined,
    packages: (rest[0] ?? "")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
  };
}
