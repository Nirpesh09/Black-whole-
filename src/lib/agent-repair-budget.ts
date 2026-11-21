// Three failing checks allow the initial failure and two repair attempts.
export const MAX_FAILED_CHECKS = 3;

export function readFailedChecks(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? Math.min(value, MAX_FAILED_CHECKS)
    : 0;
}

export function countFailedCheck(previous: unknown, failed: boolean): number {
  return Math.min(MAX_FAILED_CHECKS, readFailedChecks(previous) + Number(failed));
}
