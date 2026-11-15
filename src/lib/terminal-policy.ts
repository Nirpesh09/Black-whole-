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

export function appendLimited(current: string, chunk: string) {
  if (current.length >= TERMINAL_MAX_OUTPUT_BYTES) return current;
  return (current + chunk).slice(0, TERMINAL_MAX_OUTPUT_BYTES);
}
