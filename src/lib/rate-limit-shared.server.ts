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
import type { SupabaseClient } from "@supabase/supabase-js";

// The optional migration is not in the managed generated schema yet.
// Describe only its existing RPC contract without changing auth or fallback.
type RateLimitDatabase = {
  public: {
    Tables: Record<string, never>;
    Views: Record<string, never>;
    Functions: {
      bw_rate_limit_hit: {
        Args: { p_key: string; p_window_ms: number };
        Returns: number;
      };
    };
  };
};

const warned = new Set<string>();

/** Client IP, trusting ONLY the Cloudflare-set header (client cannot spoof it).
 * x-forwarded-for / x-real-ip are client-controlled and must never be used:
 * without cf-connecting-ip the client is "unknown" (one shared bucket). */
function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  return "unknown";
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
    const rateLimitClient = supabaseAdmin as unknown as SupabaseClient<RateLimitDatabase>;
    for (const key of keys) {
      const { data, error } = await rateLimitClient.rpc("bw_rate_limit_hit", {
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
      // Loud in production: a missing/failed shared-rate-limit migration
      // silently removes the global cap, and the in-memory fallback must
      // never pass unnoticed. Grep logs for [rate-limit-shared-fallback].
      if (process.env.NODE_ENV === "production") {
        console.error(
          `[rate-limit-shared-fallback] scope="${scope}" shared store unavailable in production — ` +
            `global rate limit is OFF, in-memory only. Apply supabase/migrations/20261115000000_shared_rate_limit.sql. ` +
            `Cause: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
    return { ...local, shared: false };
  }

  if (retryAfterMs > 0) {
    return { ok: false, retryAfterMs, limit, remaining: 0, shared: counted };
  }
  return { ...local, shared: counted };
}
