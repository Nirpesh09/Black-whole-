// ---------------------------------------------------------------------------
// In-memory token-bucket rate limiter, per client IP + route scope.
//
// Usage in an API handler:
//
//   import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
//   const verdict = checkRateLimit(request, { limit: 60, windowMs: 60_000, scope: "build-chat" });
//   if (!verdict.ok) return rateLimited(verdict.retryAfterMs);
//
// NOTE: buckets live in process memory, so on multi-instance deploys each
// instance keeps its own budget. This is a first line of defense; for a hard
// global cap use a shared store (Redis / Upstash) later.
// ---------------------------------------------------------------------------

interface Bucket {
  tokens: number;
  lastRefill: number;
}

const buckets = new Map<string, Bucket>();

export interface RateLimitOptions {
  /** max requests per window (default 60) */
  limit?: number;
  /** window length in ms (default 60_000) */
  windowMs?: number;
  /** route scope so budgets are per-route (default "global") */
  scope?: string;
}

export interface RateLimitVerdict {
  ok: boolean;
  retryAfterMs: number;
  limit: number;
  remaining: number;
}

function clientIp(req: Request): string {
  // cf-connecting-ip is set by Cloudflare and cannot be spoofed by the
  // client; x-forwarded-for can, so it must never win over it.
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0];
    if (first) return first.trim();
  }
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  return "unknown";
}

export function checkRateLimit(req: Request, opts: RateLimitOptions = {}): RateLimitVerdict {
  const limit = Math.max(1, Math.floor(opts.limit ?? 60));
  const windowMs = Math.max(1_000, opts.windowMs ?? 60_000);
  const scope = opts.scope ?? "global";
  const key = `${scope}:${clientIp(req)}`;
  const now = Date.now();

  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { tokens: limit, lastRefill: now };
    buckets.set(key, bucket);
  }

  // Refill tokens proportionally to elapsed time (token bucket).
  const elapsed = now - bucket.lastRefill;
  if (elapsed > 0) {
    bucket.tokens = Math.min(limit, bucket.tokens + (elapsed / windowMs) * limit);
    bucket.lastRefill = now;
  }

  if (bucket.tokens >= 1) {
    bucket.tokens -= 1;
    return { ok: true, retryAfterMs: 0, limit, remaining: Math.floor(bucket.tokens) };
  }

  const retryAfterMs = Math.max(1, Math.ceil(((1 - bucket.tokens) / limit) * windowMs));
  return { ok: false, retryAfterMs, limit, remaining: 0 };
}

/** Standard 429 response with a Retry-After header. */
export function rateLimited(retryAfterMs: number): Response {
  return new Response(
    JSON.stringify({
      ok: false,
      error: { code: "rate_limited", message: "Too many requests. Please slow down and try again." },
    }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(Math.max(1, Math.ceil(retryAfterMs / 1000))),
      },
    },
  );
}

let lastSweep = Date.now();

/** Opportunistically drop stale buckets so the map cannot grow forever. */
export function sweepRateLimitBuckets(maxAgeMs = 10 * 60_000): void {
  const now = Date.now();
  if (now - lastSweep < maxAgeMs) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (now - bucket.lastRefill > maxAgeMs) buckets.delete(key);
  }
}
