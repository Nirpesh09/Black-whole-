// Admin ban controls: account ban, IP ban, both, unbans, ban list, audit.
// Every action requires a live admin grant (assertAdmin) and writes through
// ban-enforcement.server.ts so all enforcement tables stay in agreement.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { assertAdmin } from "./admin.server";

const expiry = z.string().datetime().nullable().optional();
const reason = z.string().trim().min(1).max(500);

/** Guardrails: never ban yourself, never ban staff (owner/admin/mod). */
async function assertBannable(adminId: string, targetUserId: string) {
  if (adminId === targetUserId) throw new Error("You cannot ban your own account.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: role, error } = await supabaseAdmin.rpc("staff_role", { _user_id: targetUserId });
  if (error) throw new Error("Authorization check failed");
  if (role) throw new Error("Cannot ban a staff account. Remove their staff role first.");
}

async function emailOf(userId: string): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
  return data?.user?.email ?? null;
}

export const adminBanAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        reason,
        expiresAt: expiry,
        alsoIpBan: z.boolean().optional().default(false),
        subnet: z.boolean().optional().default(false),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    await assertBannable(context.userId, data.userId);
    const { banAccountEverywhere } = await import("./ban-enforcement.server");
    const email = await emailOf(data.userId);
    const r = await banAccountEverywhere({
      adminId: context.userId,
      userId: data.userId,
      email,
      reason: data.reason,
      expiresAt: data.expiresAt ?? null,
      alsoIpBan: data.alsoIpBan,
      subnet: data.subnet,
    });
    return { ok: true, ipsBanned: r.ipsBanned };
  });

export const adminUnbanAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { unbanAccountEverywhere } = await import("./ban-enforcement.server");
    await unbanAccountEverywhere({
      adminId: context.userId,
      userId: data.userId,
      email: await emailOf(data.userId),
    });
    return { ok: true };
  });

export const adminBanIp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ip: z.string().trim().min(3).max(64),
        reason,
        expiresAt: expiry,
        subnet: z.boolean().optional().default(false),
        userId: z.string().uuid().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { banIpEverywhere, normalizeIp, subnetKey } = await import("./ban-enforcement.server");
    const ip = normalizeIp(data.ip);
    if (!ip) throw new Error(`Not a valid IP address: ${data.ip}`);
    // Lockout guard: an admin cannot IP-ban the network they are on.
    const { getRequest } = await import("@tanstack/react-start/server");
    const { clientIp } = await import("./auth-guard.server");
    const current = normalizeIp(clientIp(getRequest().headers));
    if (current && (current === ip || (data.subnet && subnetKey(current) === subnetKey(ip)))) {
      throw new Error("That is your own IP address — banning it would lock you out.");
    }
    const r = await banIpEverywhere({
      adminId: context.userId,
      ip,
      reason: data.reason,
      expiresAt: data.expiresAt ?? null,
      subnet: data.subnet,
      userId: data.userId ?? null,
    });
    return { ok: true, ...r };
  });

export const adminUnbanIp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ip: z.string().trim().min(3).max(64),
        subnet: z.boolean().optional().default(false),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { unbanIpEverywhere } = await import("./ban-enforcement.server");
    await unbanIpEverywhere({ adminId: context.userId, ip: data.ip, subnet: data.subnet });
    return { ok: true };
  });

/** All bans in one list: account bans, IP/subnet bans, email bans. */
export const adminListAllBans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId, "moderator");
    const { supabaseAdmin: typedAdmin } = await import("@/integrations/supabase/client.server");
    const supabaseAdmin = typedAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
    const now = Date.now();
    const active = (e: string | null) => !e || new Date(e).getTime() > now;
    const [accounts, ips, emails] = await Promise.all([
      supabaseAdmin
        .from("account_moderation")
        .select("user_id, status, reason, suspended_until, updated_by, updated_at")
        .in("status", ["banned", "suspended"])
        .order("updated_at", { ascending: false })
        .limit(300),
      supabaseAdmin
        .from("ip_bans")
        .select(
          "id, scope, ip_raw, ip_display, reason, expires_at, created_by, user_id, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(300),
      supabaseAdmin
        .from("banned_emails")
        .select("id, email_display, reason, expires_at, created_by, user_id, created_at")
        .order("created_at", { ascending: false })
        .limit(300),
    ]);
    return {
      accountBans: (accounts.data ?? []).map((r) => ({
        ...r,
        active: r.status === "banned" || active(r.suspended_until),
      })),
      ipBans: (ips.data ?? []).map((r) => ({ ...r, active: active(r.expires_at) })),
      emailBans: (emails.data ?? []).map((r) => ({ ...r, active: active(r.expires_at) })),
    };
  });

/** IPs known for one account (for the user-detail panel + IP-ban button). */
export const adminUserIps = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId, "moderator");
    const { supabaseAdmin: typedAdmin } = await import("@/integrations/supabase/client.server");
    const supabaseAdmin = typedAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
    const [hist, sessions] = await Promise.all([
      supabaseAdmin
        .from("user_ip_history")
        .select("ip_raw, ip_display, first_seen, last_seen, login_count")
        .eq("user_id", data.userId)
        .order("last_seen", { ascending: false })
        .limit(20),
      supabaseAdmin
        .from("visitor_sessions")
        .select(
          "ip_raw, ip_display, first_seen, last_seen, page_views, browser, os, device, country, city",
        )
        .eq("user_id", data.userId)
        .order("last_seen", { ascending: false })
        .limit(20),
    ]);
    return { history: hist.data ?? [], sessions: sessions.data ?? [] };
  });

export const adminBanAudit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId, "moderator");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("admin_audit_log")
      .select("id, admin_id, action, target_user_id, details, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return { entries: data ?? [] };
  });
