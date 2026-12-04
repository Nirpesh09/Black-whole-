// The automatic Node.js preview.
//
// The assembled `preview_html` is a single merged document, so a real multi-page
// project loses its relative links, its separate CSS/JS files and anything a
// framework dev server would do. This serves the project's ACTUAL file tree from
// its own machine over a real Node HTTP server, so what the user sees is what was
// written — and it starts by itself after the first write, because the user should
// never have to ask for a preview or run a command to get one.
//
// The server below is deliberately dependency-free: it must boot on a machine
// where nothing has been installed yet.

import { runInSandbox, sandboxHostUrl, type SandboxSession } from "./agent-sandbox.server";

/** Port the static preview listens on inside the machine. */
export const PREVIEW_PORT = 4321;
/** Where a framework dev server is expected when the project has one. */
export const DEV_PORT = 5173;
const SERVER_PATH = "/home/user/.blackhole/preview-server.mjs";

/**
 * A complete, dependency-free static file server. Written to the machine and run
 * with plain `node`, so it works before any install has happened.
 *
 * Kept as a plain string (no nested template literals) so it can be written to
 * disk verbatim.
 */
export const PREVIEW_SERVER_SOURCE = `
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";

const ROOT = process.env.PREVIEW_ROOT || "/home/user/project";
const PORT = Number(process.env.PORT || 4321);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".cjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".wasm": "application/wasm",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
};

function typeOf(path) {
  return MIME[extname(path).toLowerCase()] || "application/octet-stream";
}

// Resolve inside ROOT only. A request can never read outside the project.
function resolveWithin(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0].split("#")[0]);
  const candidate = normalize(join(ROOT, decoded));
  if (candidate !== ROOT && !candidate.startsWith(ROOT + sep)) return null;
  return candidate;
}

async function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({ "cache-control": "no-store" }, headers || {}));
  res.end(body);
}

const server = createServer(async (req, res) => {
  try {
    let target = resolveWithin(req.url || "/");
    if (!target) return send(res, 403, "Forbidden");

    let info = await stat(target).catch(() => null);
    if (info && info.isDirectory()) {
      const index = join(target, "index.html");
      const indexInfo = await stat(index).catch(() => null);
      if (indexInfo && indexInfo.isFile()) {
        target = index;
        info = indexInfo;
      } else {
        // A real directory listing, so a project without index.html still shows
        // something truthful instead of a blank page.
        const { readdir } = await import("node:fs/promises");
        const entries = await readdir(target, { withFileTypes: true });
        const rows = entries
          .map((e) => {
            const name = escapeHtml(e.name);
            const href = escapeHtml(encodeURIComponent(e.name) + (e.isDirectory() ? "/" : ""));
            return '<li><a href="' + href + '">' + name + "</a></li>";
          })
          .join("");
        return send(
          res,
          200,
          "<!doctype html><meta charset=utf-8><title>Index of " +
            escapeHtml(req.url || "/") +
            '</title><body style="font:14px ui-monospace,monospace;padding:24px"><h2>Index of ' +
            escapeHtml(req.url || "/") +
            "</h2><ul>" + rows + "</ul>",
          { "content-type": "text/html; charset=utf-8" },
        );
      }
    }
    if (!info || !info.isFile()) return send(res, 404, "Not found: " + (req.url || "/"));

    const body = await readFile(target);
    return send(res, 200, body, {
      "content-type": typeOf(target),
      "content-length": String(body.length),
    });
  } catch (err) {
    return send(res, 500, String(err && err.message ? err.message : err));
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("preview listening on 0.0.0.0:" + PORT + " serving " + ROOT);
});
`;

export type PreviewKind = "node-static" | "dev-script";

export type PreviewState = {
  ready: boolean;
  kind: PreviewKind;
  url: string | null;
  port: number;
  httpStatus: number | null;
  command: string;
  detail: string;
  /** True when the preview could not be proven, so the UI must not claim it works. */
  error?: string;
};

/**
 * The readiness probe both preview paths share. The server is asked from
 * INSIDE its own machine (node is guaranteed present — it runs the preview
 * server itself), because the public ingress URL can lag behind the real
 * server or be unreachable from this app server while the server is
 * genuinely listening. A public-URL-only check reported live servers as
 * dead, and the agent then burned attempts on alternatives that collided on
 * the same port.
 */
export function internalProbeCommand(port: number): string {
  return `node -e "fetch('http://127.0.0.1:${port}/',{signal:AbortSignal.timeout(4000)}).then(r=>console.log(r.status)).catch(()=>console.log(0))"`;
}

/** Parse the probe's printed status: a number, or null when it printed nothing usable. */
export function parseProbeStatus(stdout: string): number | null {
  const code = parseInt(stdout.trim(), 10);
  return Number.isFinite(code) ? code : null;
}

/** A probe status proves a server is listening (any 2xx–4xx is an answer). */
export function internalStatusIsAlive(code: number | null): boolean {
  return code != null && code >= 200 && code < 500;
}

/**
 * Poll until the port answers inside the machine. Returns the first 2xx–4xx
 * status, or null after `attempts` tries. The ~100s budget covers a cold
 * start (e.g. npx downloading a server package before it can listen).
 */
export async function waitForPortInsideMachine(
  session: SandboxSession,
  port: number,
  attempts = 20,
): Promise<{ status: number | null; afterAttempts: number }> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const probe = await runInSandbox({
      session,
      command: internalProbeCommand(port),
      timeoutMs: 10_000,
    });
    const code = parseProbeStatus(probe.stdout);
    if (internalStatusIsAlive(code)) return { status: code, afterAttempts: attempt + 1 };
    await new Promise((r) => setTimeout(r, 1000));
  }
  return { status: null, afterAttempts: attempts };
}

/**
 * Start the project's preview on its machine and PROVE it answers before
 * reporting a URL. If it cannot be proven, that is what gets reported — the UI
 * falls back to the static preview rather than showing a dead link.
 */
export async function startPreview(opts: {
  session: SandboxSession;
  kind?: PreviewKind;
  devCommand?: string;
  files?: { path: string; content: string }[];
}): Promise<PreviewState> {
  const { session } = opts;
  const kind: PreviewKind = opts.kind ?? "node-static";
  const port = kind === "dev-script" ? DEV_PORT : PREVIEW_PORT;

  // Stop anything already listening on that port so a restart is never ambiguous.
  await runInSandbox({
    session,
    command: `fuser -k ${port}/tcp >/dev/null 2>&1 || true`,
    timeoutMs: 20_000,
  });

  let command: string;
  if (kind === "dev-script" && opts.devCommand) {
    command = opts.devCommand;
  } else {
    await session.sandbox.files.makeDir("/home/user/.blackhole").catch(() => undefined);
    await session.sandbox.files.write(SERVER_PATH, PREVIEW_SERVER_SOURCE);
    command = `PREVIEW_ROOT=/home/user/project PORT=${port} node ${SERVER_PATH}`;
  }

  let detail = "";
  try {
    await session.sandbox.commands.run(command, {
      cwd: "/home/user/project",
      background: true,
      timeoutMs: 15 * 60_000,
    });
    detail = `started: ${command}`;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ready: false,
      kind,
      url: null,
      port,
      httpStatus: null,
      command,
      detail,
      error: `The preview server did not start: ${message}`,
    };
  }

  const url = await sandboxHostUrl(session.sandbox, port);
  if (!url) {
    return {
      ready: false,
      kind,
      url: null,
      port,
      httpStatus: null,
      command,
      detail,
      error:
        "The preview server started inside the machine but this SDK exposes no public host URL for its port, so it cannot be shown.",
    };
  }

  // Phase 1 — prove the server answers from INSIDE the machine. The public
  // ingress URL can lag behind the real server (DNS/proxy propagation), so a
  // fetch from this app server is not a reliable readiness signal on its own.
  // The repeated "did not answer within 14s" failures were exactly this: the
  // diagnostic showed the port LISTENING while every external fetch failed.
  // node is guaranteed present (it runs the preview server itself).
  const internal = await waitForPortInsideMachine(session, port);
  const internalStatus = internal.status;
  const internalAfterS = internal.status != null ? internal.afterAttempts : 0;

  if (internalStatus == null) {
    // The server never answered even locally — a genuine failure. Report the
    // machine's own listener state so it stays diagnosable, not mysterious.
    const logs = await runInSandbox({
      session,
      command: `ss -ltn 2>/dev/null | grep ':${port}' || echo 'port ${port} is not listening'`,
      timeoutMs: 20_000,
    });
    return {
      ready: false,
      kind,
      url: null,
      port,
      httpStatus: null,
      command,
      detail: logs.stdout.trim() || detail,
      error: `The preview server did not answer on port ${port} within ~20s (checked inside the machine). ${logs.stdout.trim()}`,
    };
  }

  // Phase 2 — the server is proven alive. Now give the public ingress URL a
  // chance to catch up, with backoff. This is usually just a few seconds of
  // DNS/proxy propagation after the port starts listening.
  let httpStatus: number | null = null;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      httpStatus = res.status;
      if (res.ok || res.status === 404) {
        return {
          ready: true,
          kind,
          url,
          port,
          httpStatus,
          command,
          detail: `${detail} · answered HTTP ${internalStatus} inside the machine after ${internalAfterS}s; public URL answered HTTP ${res.status}`,
        };
      }
    } catch {
      /* ingress may still be propagating — back off and retry */
    }
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }

  // The server is proven working inside the machine; only the public URL could
  // not be reached from here yet. Report it anyway — it normally starts working
  // from the user's browser once propagation finishes — and say so honestly.
  return {
    ready: true,
    kind,
    url,
    port,
    httpStatus,
    command,
    detail: `${detail} · answered HTTP ${internalStatus} inside the machine after ${internalAfterS}s; public URL not yet reachable from here (ingress may still be propagating)`,
  };
}

/**
 * Push the changed files to the machine so the running preview serves the new
 * content immediately. The server reads from disk on every request, so no restart
 * is needed — the preview updates live as the agent works.
 */
export async function refreshPreviewFiles(
  session: SandboxSession,
  files: { path: string; content: string }[],
): Promise<{ written: number }> {
  const { syncWorkspace } = await import("./agent-sandbox.server");
  return syncWorkspace(session.sandbox, files);
}

/**
 * Decide which preview a project deserves, from what is really on disk. A project
 * with a real dev script and installed dependencies gets the framework server;
 * everything else gets the dependency-free static server.
 */
export async function detectPreviewKind(
  session: SandboxSession,
  files: { path: string; content: string }[],
): Promise<{ kind: PreviewKind; devCommand?: string; reason: string }> {
  const pkg = files.find((f) => /(^|\/)package\.json$/i.test(f.path));
  if (!pkg) {
    return { kind: "node-static", reason: "no package.json — serving the real files directly" };
  }
  let scripts: Record<string, unknown> = {};
  try {
    scripts = (JSON.parse(pkg.content) as { scripts?: Record<string, unknown> }).scripts ?? {};
  } catch {
    return {
      kind: "node-static",
      reason: "package.json did not parse — serving the real files directly",
    };
  }
  const devScript = ["dev", "start", "serve"].find(
    (name) => typeof scripts[name] === "string" && (scripts[name] as string).trim().length > 0,
  );
  if (!devScript) {
    return { kind: "node-static", reason: "package.json has no dev/start/serve script" };
  }
  const deps = await runInSandbox({
    session,
    command: "test -d node_modules && echo present || echo missing",
    timeoutMs: 20_000,
  });
  if (!deps.stdout.includes("present")) {
    return {
      kind: "node-static",
      reason: `"${devScript}" exists but node_modules is missing — static preview until install_packages runs`,
    };
  }
  return {
    kind: "dev-script",
    devCommand: `npm run ${devScript} --silent -- --host 0.0.0.0 --port ${DEV_PORT}`,
    reason: `running the project's real "${devScript}" script`,
  };
}

function escapeHtml(v: string): string {
  return v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
