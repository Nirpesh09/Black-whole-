export const TERMINAL_COMMAND_TIMEOUT_MS = 45_000;
export const TERMINAL_SANDBOX_TIMEOUT_MS = 60_000;
export const TERMINAL_MAX_OUTPUT_BYTES = 200_000;
export const TERMINAL_ALLOWED_HOSTS = [
  "registry.npmjs.org",
  "github.com",
  "objects.githubusercontent.com",
];

const DENIED = [
  /(^|\s)(sudo|su|mount|umount|iptables|nft|systemctl|service|reboot|shutdown)\b/i,
  /(^|\s)(docker|podman|kubectl)\b/i,
  /\/proc\/|\/sys\/|\/dev\//i,
  /(^|\s)(curl|wget|nc|ncat|socat|ssh|scp)\b/i,
  /\b(chmod\s+[0-7]*7[0-7]*|chown)\b/i,
  // Destructive git: history/branch rewrites and forced deletes. The
  // prompt-only "never destructive git" rule was bypassable — enforce it
  // here. --force-with-lease stays allowed: it refuses when the remote moved.
  /\bgit\s+(reset\s+--hard|push\s+(--force(?!-with-lease)|-f)\b|clean\s+-[a-z]*f[a-z]*)/i,
];

/**
 * Superagent runs with wider powers than the project agent: it may fetch over
 * the network and install packages inside its disposable sandbox. Host-level
 * and privilege-escalation commands stay refused for both.
 */
const SUPERAGENT_DENIED = [
  /(^|\s)(sudo|su|mount|umount|iptables|nft|systemctl|service|reboot|shutdown)\b/i,
  /(^|\s)(docker|podman|kubectl)\b/i,
  /\/proc\/|\/sys\/|\/dev\//i,
  /(^|\s)(ssh|scp)\b/i,
  /\brm\s+-rf\s+\/(\s|$)/i,
  // Destructive git (same rule as the project level — see DENIED above).
  /\bgit\s+(reset\s+--hard|push\s+(--force(?!-with-lease)|-f)\b|clean\s+-[a-z]*f[a-z]*)/i,
];

export const SUPERAGENT_COMMAND_TIMEOUT_MS = 120_000;
export const SUPERAGENT_SANDBOX_TIMEOUT_MS = 180_000;
export const SUPERAGENT_ALLOWED_HOSTS = [
  ...TERMINAL_ALLOWED_HOSTS,
  "pypi.org",
  "files.pythonhosted.org",
  "registry.yarnpkg.com",
  "deb.debian.org",
  "api.github.com",
  "raw.githubusercontent.com",
];

export type CommandLevel = "project" | "superagent";

export function isCommandAllowed(command: string, level: CommandLevel = "project") {
  const rules = level === "superagent" ? SUPERAGENT_DENIED : DENIED;
  return !rules.some((pattern) => pattern.test(command));
}

export function assertCommandAllowed(command: string, level: CommandLevel = "project") {
  if (!isCommandAllowed(command, level)) {
    throw new Error("Command rejected by the sandbox safety policy.");
  }
}

/**
 * Does this command start a long-running server? Servers run forever and
 * run_command kills every command after 120s (exit -1), so a server started
 * here always dies as a timeout — and the model then burns the repair loop
 * on it (2026-12-06 Max live test: `python3 -m http.server 8073` via
 * run_command, exit -1, ~2 min burned, serve task failed). Servers go
 * through run_dev_server, which starts them detached and proves they
 * answer. This is the server-side enforcement of the prompt-only rule in
 * run_command's description.
 *
 * Matches only direct server starts, one shell segment at a time (a
 * `cd ... &&` prefix is split off first). Build/test/install commands are
 * NOT matched: `npm run build`, `npm test`, `npx vite build`, `next build`
 * and `python3 -m pip install` all exit on their own and stay allowed.
 * A bare `node server.js` is deliberately NOT matched — the filename alone
 * does not prove it serves forever.
 */
const SERVER_START_PATTERNS = [
  /^(python3?|python)\s+-m\s+(http\.server|SimpleHTTPServer)\b/i,
  /^(npx|pnpm\s+dlx|yarn\s+dlx)\s+(serve|http-server)\b/i,
  /^(npx|pnpm\s+dlx|yarn\s+dlx)\s+vite(?!\s+build)\b/i,
  /^(npx|pnpm\s+dlx|yarn\s+dlx)\s+next\s+(dev|start)\b/i,
  /^(npm|yarn|pnpm)\s+(run\s+)?(dev|start|preview|serve)\b/i,
  /^(vite|next)(\s+(dev|start|preview))?\s*$/i,
  /^(serve|http-server)\b/i,
  /^(uvicorn|gunicorn)\b/i,
  /^flask\s+run\b/i,
  /^php\s+-S\b/i,
];

export function isServerStartCommand(command: string): boolean {
  if (!command || typeof command !== "string") return false;
  // One shell segment at a time; a `cd <dir> &&` prefix must not hide the
  // real command, and neither must a leading `VAR=value` env assignment.
  const segments = command.split(/&&|\|\||;|\n/);
  return segments.some((segment) => {
    const stripped = segment
      .trim()
      .replace(/^([A-Za-z_][A-Za-z0-9_]*=[^\s]+\s+)+/, "");
    return SERVER_START_PATTERNS.some((pattern) => pattern.test(stripped));
  });
}

/** The directed refusal a server-start command gets instead of running. */
export const SERVER_START_REFUSAL =
  "Do not start a server with run_command — every command is killed after 120s, so a server always dies as a timeout (exit -1). Start servers with run_dev_server instead: it starts them detached and proves they answer.";

export function appendLimited(current: string, chunk: string) {
  if (current.length >= TERMINAL_MAX_OUTPUT_BYTES) return current;
  return (current + chunk).slice(0, TERMINAL_MAX_OUTPUT_BYTES);
}
