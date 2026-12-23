import { timingSafeEqual } from "node:crypto";

/** Constant-time comparison of exact nonempty UTF-8 secrets. */
export function schedulerSecretMatches(expected: string, provided: string | null): boolean {
  if (!expected || !provided) return false;
  const want = Buffer.from(expected);
  const got = Buffer.from(provided);
  return want.length === got.length && timingSafeEqual(want, got);
}

export function sweepKeyOk(request: Request): boolean {
  return schedulerSecretMatches(
    process.env.AGENT_SCHED_SECRET || process.env.WATCH_SECRET || "",
    request.headers.get("x-sweep-key"),
  );
}
