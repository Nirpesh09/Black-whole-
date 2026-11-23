// Server-only helpers for password auth hardening: lockout tracking and a
// publishable-key Supabase client used to perform sign-in/sign-up server side.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomBytes } from "node:crypto";
import type { Database } from "@/integrations/supabase/types";

export const LOCKOUT_MAX_FAILURES = 10;
export const LOCKOUT_WINDOW_MIN = 15;

export async function createPublicAuthClient(): Promise<SupabaseClient<Database>> {
  // Verified pair — the same resolution the browser receives, so the password
  // check and the OAuth exchange always talk to the project the key belongs to.
  const { resolveSupabaseEndpoint } = await import("@/lib/supabase-endpoint.server");
  const { url, key } = await resolveSupabaseEndpoint();
  if (!url || !key) {
    const missing = [
      ...(!url ? ["SUPABASE_URL"] : []),
      ...(!key ? ["SUPABASE_PUBLISHABLE_KEY (or legacy SUPABASE_ANON_KEY)"] : []),
    ];
    console.error(`[Auth] Missing Supabase env var(s): ${missing.join(", ")}`);
    throw new Error("Authentication is temporarily unavailable.");
  }
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

export function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function randomCode(bytes = 5): string {
  return randomBytes(bytes).toString("hex").toUpperCase().match(/.{1,5}/g)!.join("-");
}

/** How many minutes the account is locked for, or 0 when it is not locked. */
export async function lockoutMinutesRemaining(email: string): Promise<number> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - LOCKOUT_WINDOW_MIN * 60_000).toISOString();
  const { data } = await supabaseAdmin
    .from("login_attempts")
    .select("created_at, successful")
    .eq("email", email.toLowerCase())
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(50);

  if (!data) return 0;
  const failures: { created_at: string }[] = [];
  for (const row of data) {
    if (row.successful) break;
    failures.push(row);
  }
  if (failures.length < LOCKOUT_MAX_FAILURES) return 0;
  const oldest = failures[failures.length - 1]!;
  const unlockAt = new Date(oldest.created_at).getTime() + LOCKOUT_WINDOW_MIN * 60_000;
  return Math.max(0, Math.ceil((unlockAt - Date.now()) / 60_000));
}

export const IP_MAX_ATTEMPTS = 25;
export const IP_WINDOW_MIN = 15;

/**
 * Network-level rate limit. The per-account lockout above stops one account
 * being brute forced; this stops one machine spraying many accounts, and it
 * also throttles sign-up floods from a single source.
 */
export async function ipRateLimited(
  ip: string | null,
  max = IP_MAX_ATTEMPTS,
  windowMin = IP_WINDOW_MIN,
): Promise<boolean> {
  if (!ip) return false;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - windowMin * 60_000).toISOString();
  const { count } = await supabaseAdmin
    .from("login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("ip_address", ip)
    .gte("created_at", since);
  return (count ?? 0) >= max;
}

export async function recordLoginAttempt(email: string, ip: string | null, successful: boolean) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("login_attempts").insert({
    email: email.toLowerCase(),
    ip_address: ip,
    successful,
  });
}

/**
 * Client IP, from the Cloudflare header ONLY. Never fall back to
 * X-Forwarded-For (audit 6.1): the first XFF value is client-controlled
 * on any path that is not behind Cloudflare, so trusting it lets an
 * attacker spoof their IP past the rate limits and pollute the audit
 * log. When the Cloudflare header is absent the IP is unknown (null)
 * and callers treat it as unthrottled-by-IP — the per-account lockout
 * still applies. NOTE: rate-limit-shared.server.ts and rate-limit.ts
 * still read XFF as a fallback; they are outside this fix round and
 * need the same treatment.
 */
export function clientIp(headers: Headers): string | null {
  return headers.get("cf-connecting-ip")?.trim() || null;
}
