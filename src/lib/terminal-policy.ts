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
];

export function isCommandAllowed(command: string) {
  return !DENIED.some((pattern) => pattern.test(command));
}

export function assertCommandAllowed(command: string) {
  if (!isCommandAllowed(command)) {
    throw new Error("Command rejected by the sandbox safety policy.");
  }
}

export function appendLimited(current: string, chunk: string) {
  if (current.length >= TERMINAL_MAX_OUTPUT_BYTES) return current;
  return (current + chunk).slice(0, TERMINAL_MAX_OUTPUT_BYTES);
}
