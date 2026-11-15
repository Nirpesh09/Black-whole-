// ---------------------------------------------------------------------------
// Shared (cross-instance) rate limit store.
//
// Why: src/lib/rate-limit.ts keeps its buckets in process memory, so two
// instances (or a restart) each get a fresh budget. This module puts the same
// counter in Postgres through a single atomic function, so the limit holds
// across every instance and survives deploys.
//
// Availability first: if the store is missing or errors, the caller is let
// through and the in-memory limiter in the route stays in charge. A rate
// limiter that fails closed would take the whole app down with the database.
//
// The counter rows are created by supabase/migrations/20261115000000_shared_rate_limit.sql
// and only the service role may touch them.
// ---------------------------------------------------------------------------
import { checkRateLimit, type RateLimitOptions, type RateLimitVerdict } from "@/lib/rate-limit";

const warned = new Set<string>();

/** Client IP, preferring the Cloudflare-set header (client cannot spoof it). */
function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return (xff.split(",")[0] ?? "").trim();
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export interface SharedLimitOptions extends RateLimitOptions {
  /** Extra key, usually the signed-in user id, so limits apply per account. */
  identity?: string | null;
}

export async function checkRateLimitShared(
  req: Request,
  opts: SharedLimitOptions = {},
): Promise<RateLimitVerdict & { shared: boolean }> {
  const limit = Math.max(1, Math.floor(opts.limit ?? 60));
  const windowMs = Math.max(1_000, opts.windowMs ?? 60_000);
  const scope = opts.scope ?? "global";

  // Local budget first: it is free, it absorbs bursts, and it still works if
  // Postgres is unreachable.
  const local = checkRateLimit(req, { limit, windowMs, scope });
  if (!local.ok) return { ...local, shared: false };

  // Per account as well as per IP — a single account behind many IPs, or many
  // accounts behind one IP, both have to be caught.
  const keys = [`${scope}:ip:${clientIp(req)}`];
  if (opts.identity) keys.push(`${scope}:user:${opts.identity}`);

  let counted = false;
  let retryAfterMs = 0;

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    for (const key of keys) {
      const { data, error } = await supabaseAdmin.rpc("bw_rate_limit_hit", {
        p_key: key.slice(0, 200),
        p_window_ms: windowMs,
      });
      if (error) throw error;
      counted = true;
      const hits = typeof data === "number" ? data : Number(data);
      if (Number.isFinite(hits) && hits > limit) {
        retryAfterMs = Math.max(retryAfterMs, windowMs);
      }
    }
  } catch (e) {
    // Function or table not deployed yet (the migration lives in supabase/
    // migrations and is applied by hand): stay in memory-only mode, warn once.
    if (!warned.has(scope)) {
      warned.add(scope);
      console.warn(
        `[rate-limit-shared] shared store unavailable for "${scope}", falling back to in-memory:`,
        e instanceof Error ? e.message : e,
      );
    }
    return { ...local, shared: false };
  }

  if (retryAfterMs > 0) {
    return { ok: false, retryAfterMs, limit, remaining: 0, shared: counted };
  }
  return { ...local, shared: counted };
}
