// Server-only admin grant session, rate limiting and audit logging.
import { useSession } from "@tanstack/react-start/server";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const GRANT_MINUTES = 30;
const RATE_LIMIT = 5;
const RATE_WINDOW_MIN = 15;
const BLOCK_MINUTES = 60;

type AdminGrant = { userId?: string; grantedAt?: number };

function sessionConfig() {
  const password = process.env["ADMIN_SESSION_SECRET"];
  if (!password) throw new Error("Admin sessions are not configured.");
  return {
    password,
    name: "warp-admin-grant",
    maxAge: GRANT_MINUTES * 60,
    cookie: { httpOnly: true, secure: true, sameSite: "strict" as const, path: "/" },
  };
}

export function clientIpOf(headers: Headers): string {
  return (
    headers.get("cf-connecting-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headers.get("x-real-ip") ??
    "unknown"
  );
}

export async function mintGrant(userId: string) {
  const session = await useSession<AdminGrant>(sessionConfig());
  await session.update({ userId, grantedAt: Date.now() });
}

export async function clearGrant() {
  const session = await useSession<AdminGrant>(sessionConfig());
  await session.clear();
}

export async function hasValidGrant(userId: string): Promise<boolean> {
  try {
    const session = await useSession<AdminGrant>(sessionConfig());
    const { userId: grantedTo, grantedAt } = session.data;
    if (!grantedTo || !grantedAt) return false;
    if (grantedTo !== userId) return false;
    return Date.now() - grantedAt < GRANT_MINUTES * 60_000;
  } catch {
    return false;
  }
}

/** Throws unless the caller is an admin AND holds a live grant. */
export async function requireAdminGrant(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<void> {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!data) throw new Error("FORBIDDEN");
  if (!(await hasValidGrant(userId))) throw new Error("ADMIN_GRANT_REQUIRED");
}

export async function logAttempt(entry: {
  userId: string | null;
  email: string | null;
  ip: string;
  ua: string | null;
  outcome: "success" | "failed" | "denied" | "blocked";
  detail: string | null;
}) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("admin_login_log").insert({
    user_id: entry.userId,
    email: entry.email,
    ip_address: entry.ip,
    user_agent: entry.ua,
    outcome: entry.outcome,
    detail: entry.detail,
  });
}

/** Failed admin attempts from this IP inside the rate-limit window. */
export async function recentFailures(ip: string): Promise<number> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - RATE_WINDOW_MIN * 60_000).toISOString();
  const { count } = await supabaseAdmin
    .from("admin_login_log")
    .select("id", { count: "exact", head: true })
    .eq("ip_address", ip)
    .neq("outcome", "success")
    .gte("created_at", since);
  return count ?? 0;
}

/** Minutes remaining on an active IP block, or 0. */
export async function getIpBlock(ip: string): Promise<number> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("admin_ip_blocks")
    .select("blocked_until")
    .eq("ip_address", ip)
    .maybeSingle();
  if (!data) return 0;
  const remaining = new Date(data.blocked_until).getTime() - Date.now();
  return remaining > 0 ? Math.ceil(remaining / 60_000) : 0;
}

/** Records the failure count and blocks the IP once the limit is exceeded. */
export async function escalate(ip: string): Promise<number> {
  const failures = await recentFailures(ip);
  if (failures >= RATE_LIMIT) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("admin_ip_blocks").upsert(
      {
        ip_address: ip,
        blocked_until: new Date(Date.now() + BLOCK_MINUTES * 60_000).toISOString(),
        reason: `${failures} failed admin attempts in ${RATE_WINDOW_MIN} minutes`,
      },
      { onConflict: "ip_address" },
    );
    await logAttempt({
      userId: null,
      email: null,
      ip,
      ua: null,
      outcome: "blocked",
      detail: `IP blocked for ${BLOCK_MINUTES} minutes`,
    });
  }
  return failures;
}

export async function consumeRecoveryCode(userId: string, code: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const hash = createHash("sha256").update(code.trim().toUpperCase(), "utf8").digest("hex");
  const { data } = await supabaseAdmin
    .from("mfa_recovery_codes")
    .select("id")
    .eq("user_id", userId)
    .eq("code_hash", hash)
    .is("used_at", null)
    .maybeSingle();
  if (!data) return false;
  await supabaseAdmin
    .from("mfa_recovery_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("id", data.id);
  return true;
}
