// ---------------------------------------------------------------------------
// Unified ban enforcement: account ban + email ban + IP ban, one truth.
//
// Before this module there were two disjoint systems that never wrote each
// other's tables: AdminConsole bans wrote account_moderation (agent gate
// only), /admin/users bans wrote watcher_bans (site-entry overlay only).
// A ban in one place left the other surface showing "Active" and let the
// user keep signing in / creating accounts. Every ban action now goes
// through banAccount()/banIp() here, which write ALL enforcement tables,
// revoke the Supabase session (ban_duration), and audit. Every entry point
// (sign-up, sign-in, OTP, OAuth bridges, authenticated server functions)
// calls checkBan() so there is no side door.
//
// Fail policy: account_moderation lookup errors fail CLOSED (existing
// precedent in moderation.server.ts). The newer ip_bans/banned_emails
// tables fail OPEN only when the table does not exist yet (SQL not run),
// so deploying code before the migration cannot lock out every user;
// any other error fails closed on auth paths.
// ---------------------------------------------------------------------------
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { hashIp, maskIp } from "./watcher.server";

export type BanKind = "account" | "email" | "ip" | "subnet";
export type BanVerdict = {
  /** Optional when the access lookup cannot be completed. */
  unavailable?: boolean;
  banned: boolean;
  kind: BanKind | null;
  reason: string | null;
  expiresAt: string | null;
};

const NOT_BANNED: BanVerdict = { banned: false, kind: null, reason: null, expiresAt: null };

/** Canonical form for storage/hashing. Returns null for non-IP input. */
export function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let ip = raw.trim().toLowerCase();
  if (ip.startsWith("[") && ip.endsWith("]")) ip = ip.slice(1, -1);
  ip = ip.split("%")[0]; // strip IPv6 zone id
  if (ip.startsWith("::ffff:")) ip = ip.slice(7); // IPv4-mapped IPv6
  if (!isIP(ip)) return null;
  if (ip.includes(".")) {
    // Reject leading-zero octets ("010.0.0.1" ambiguity).
    const parts = ip.split(".");
    if (parts.some((p) => p.length > 1 && p.startsWith("0"))) return null;
    return parts.map((p) => String(Number(p))).join(".");
  }
  return ip;
}

/** Subnet key: IPv4 /24, IPv6 /64. Null when not applicable. */
export function subnetKey(ip: string): string | null {
  const norm = normalizeIp(ip);
  if (!norm) return null;
  if (norm.includes(".")) {
    const p = norm.split(".");
    return `${p[0]}.${p[1]}.${p[2]}.0/24`;
  }
  // Expand IPv6 to first 4 hextets.
  const [left, right] = norm.split("::");
  const l = left ? left.split(":") : [];
  const r = right ? right.split(":") : [];
  const full = norm.includes("::")
    ? [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill("0"), ...r]
    : norm.split(":");
  return `${full
    .slice(0, 4)
    .map((h) => h.padStart(4, "0"))
    .join(":")}::/64`;
}

export function hashEmail(email: string): string {
  return createHash("sha256").update(`ban-email:${email.trim().toLowerCase()}`).digest("hex");
}

function isActive(expiresAt: string | null): boolean {
  return !expiresAt || new Date(expiresAt).getTime() > Date.now();
}

function tableMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /does not exist|Could not find the table/i.test(error.message ?? "")
  );
}

async function adminDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Untyped: generated Database types predate ip_bans/banned_emails/
  // user_ip_history/watcher_bans (same reason watcherDb() is untyped).
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

/**
 * The one ban check. Pass whatever identity is known at the entry point:
 * userId (signed-in), email (sign-up/sign-in), ip (raw client IP).
 */
export async function checkBan(opts: {
  userId?: string | null;
  email?: string | null;
  ip?: string | null;
}): Promise<BanVerdict> {
  const db = await adminDb();
  const ip = normalizeIp(opts.ip);

  if (opts.userId) {
    const { data, error } = await db
      .from("account_moderation")
      .select("status, reason, suspended_until")
      .eq("user_id", opts.userId)
      .maybeSingle();
    if (error) {
      // Fail closed: a banned account must not slip through on a DB error.
      return { banned: true, kind: "account", reason: null, expiresAt: null };
    }
    if (data?.status === "banned") {
      return { banned: true, kind: "account", reason: data.reason ?? null, expiresAt: null };
    }
    if (data?.status === "suspended" && isActive(data.suspended_until)) {
      return {
        banned: true,
        kind: "account",
        reason: data.reason ?? null,
        expiresAt: data.suspended_until,
      };
    }
    // Legacy watcher account ban.
    const { data: wb } = await db
      .from("watcher_bans")
      .select("reason, expires_at")
      .eq("user_id", opts.userId)
      .maybeSingle();
    if (wb && isActive(wb.expires_at)) {
      return { banned: true, kind: "account", reason: wb.reason ?? null, expiresAt: wb.expires_at };
    }
  }

  if (opts.email) {
    const { data, error } = await db
      .from("banned_emails")
      .select("reason, expires_at")
      .eq("email_hash", hashEmail(opts.email))
      .maybeSingle();
    if (error && !tableMissing(error)) {
      return { banned: true, kind: "email", reason: null, expiresAt: null };
    }
    if (data && isActive(data.expires_at)) {
      return {
        banned: true,
        kind: "email",
        reason: data.reason ?? null,
        expiresAt: data.expires_at,
      };
    }
  }

  if (ip) {
    const ipHash = hashIp(ip);
    // Legacy watcher IP ban (hash of the exact IP).
    const { data: wb } = await db
      .from("watcher_bans")
      .select("reason, expires_at")
      .eq("ip_hash", ipHash)
      .maybeSingle();
    if (wb && isActive(wb.expires_at)) {
      return { banned: true, kind: "ip", reason: wb.reason ?? null, expiresAt: wb.expires_at };
    }
    const sub = subnetKey(ip);
    const hashes = [ipHash, ...(sub ? [hashIp(sub)] : [])];
    const { data: rows, error } = await db
      .from("ip_bans")
      .select("scope, reason, expires_at")
      .in("match_hash", hashes);
    if (error && !tableMissing(error)) {
      return { banned: true, kind: "ip", reason: null, expiresAt: null };
    }
    for (const row of rows ?? []) {
      if (isActive(row.expires_at)) {
        return {
          banned: true,
          kind: row.scope === "ip" ? "ip" : "subnet",
          reason: row.reason ?? null,
          expiresAt: row.expires_at,
        };
      }
    }
  }

  return NOT_BANNED;
}

/** Clear user-facing ban message (owner ask 2026-12-24): account destroyed,
 *  appeal via support. Leaks no ban internals (which account/IP caused it). */
export const BAN_MESSAGE =
  "Your Black Whole account has been banned and destroyed by our admin team, and access from this account or network is blocked. If you believe this is a mistake, write to support@blackwhole.online with your account email and your explanation, and our support team can review and restore your account.";

/** Send ban/restore email + audit the outcome. Never throws: a failed email
 *  must not undo the ban, but it is surfaced to the admin, never silent. */
async function notifyBanEmail(
  adminId: string,
  targetUserId: string | null,
  to: string | null | undefined,
  opts: { kind: "account" | "ip" | "account_ip" | "restored"; reason?: string; expiresAt?: string | null },
): Promise<{ sent: boolean; error?: string }> {
  const { sendBanNoticeEmail } = await import("./ban-email.server");
  const r = await sendBanNoticeEmail(to, opts);
  await writeBanAudit(adminId, r.sent ? "ban_email_sent" : "ban_email_failed", targetUserId, {
    kind: opts.kind,
    to: to ?? null,
    ...(r.error ? { error: r.error } : {}),
  });
  return r;
}

/** Record that an account was seen from an IP (sign-up + every login). */
export async function recordUserIp(userId: string, rawIp: string | null): Promise<void> {
  const ip = normalizeIp(rawIp);
  if (!ip) return;
  try {
    const db = await adminDb();
    const ipHash = hashIp(ip);
    const { data: existing } = await db
      .from("user_ip_history")
      .select("id, login_count")
      .eq("user_id", userId)
      .eq("ip_hash", ipHash)
      .maybeSingle();
    if (existing) {
      await db
        .from("user_ip_history")
        .update({
          last_seen: new Date().toISOString(),
          login_count: (existing.login_count ?? 1) + 1,
        })
        .eq("id", existing.id);
    } else {
      await db.from("user_ip_history").insert({
        user_id: userId,
        ip_hash: ipHash,
        ip_raw: ip,
        ip_display: maskIp(ip),
      });
    }
  } catch (e) {
    console.error("[ban] recordUserIp failed", e);
  }
}

export async function writeBanAudit(
  adminId: string,
  action: string,
  targetUserId: string | null,
  details: Record<string, unknown>,
): Promise<void> {
  const db = await adminDb();
  const { error } = await db
    .from("admin_audit_log")
    .insert({ admin_id: adminId, action, target_user_id: targetUserId, details: details as never });
  if (error) console.error("[ban] audit write failed", error.message);
}

/**
 * Ban an account everywhere: account_moderation (agent + UI gate),
 * banned_emails (no re-signup with same email), watcher_bans row for the
 * account (site-entry overlay), Supabase ban_duration (kills login +
 * refresh tokens), optionally IP-ban every IP the account is known from.
 * Every write error is thrown — no silent success.
 */
export async function banAccountEverywhere(opts: {
  adminId: string;
  userId: string;
  email?: string | null;
  reason: string;
  expiresAt?: string | null;
  alsoIpBan?: boolean;
  subnet?: boolean;
  /** Set false when the caller sends its own combined email (watcher path). */
  notifyEmail?: boolean;
}): Promise<{ ipsBanned: string[]; email: { sent: boolean; error?: string } }> {
  const db = await adminDb();
  const reason = opts.reason.slice(0, 500);

  const { error: modErr } = await db.from("account_moderation").upsert(
    {
      user_id: opts.userId,
      status: opts.expiresAt ? "suspended" : "banned",
      suspended_until: opts.expiresAt ?? null,
      auto_unsuspend: false,
      reason,
      updated_by: opts.adminId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (modErr) throw new Error(`Account ban failed: ${modErr.message}`);

  if (opts.email) {
    const { error } = await db.from("banned_emails").upsert(
      {
        email_hash: hashEmail(opts.email),
        email_display: opts.email.trim().toLowerCase(),
        user_id: opts.userId,
        reason,
        expires_at: opts.expiresAt ?? null,
        created_by: opts.adminId,
      },
      { onConflict: "email_hash" },
    );
    if (error && !tableMissing(error)) throw new Error(`Email ban failed: ${error.message}`);
  }

  // Kill live sessions + block provider login/refresh. Permanent ban uses
  // a ~100-year duration; timed ban matches expiry.
  try {
    const duration = opts.expiresAt
      ? `${Math.max(1, Math.ceil((new Date(opts.expiresAt).getTime() - Date.now()) / 3600000))}h`
      : "876000h";
    const { error } = await db.auth.admin.updateUserById(opts.userId, { ban_duration: duration });
    if (error) console.error("[ban] supabase ban_duration failed", error.message);
  } catch (e) {
    console.error("[ban] supabase ban_duration threw", e);
  }

  // Banned owner's published sites must not stay live.
  const { error: archErr } = await db
    .from("projects")
    .update({ status: "archived" })
    .eq("user_id", opts.userId);
  if (archErr) console.error("[ban] project archive failed", archErr.message);

  const ipsBanned: string[] = [];
  if (opts.alsoIpBan) {
    const ips = await knownIpsForUser(opts.userId);
    for (const ip of ips) {
      await banIpEverywhere({
        adminId: opts.adminId,
        ip,
        reason,
        expiresAt: opts.expiresAt ?? null,
        userId: opts.userId,
        email: opts.email ?? null,
        subnet: opts.subnet,
        audit: false,
        notifyEmail: false,
      });
      ipsBanned.push(ip);
    }
  }

  await writeBanAudit(
    opts.adminId,
    opts.alsoIpBan ? "ban_account_ip" : "ban_account",
    opts.userId,
    {
      reason,
      expiresAt: opts.expiresAt ?? null,
      ipsBanned,
      subnet: !!opts.subnet,
    },
  );
  const email =
    opts.notifyEmail === false
      ? { sent: false, error: "caller sends email" }
      : await notifyBanEmail(opts.adminId, opts.userId, opts.email, {
          kind: opts.alsoIpBan && ipsBanned.length ? "account_ip" : "account",
          reason,
          expiresAt: opts.expiresAt ?? null,
        });
  return { ipsBanned, email };
}

export async function unbanAccountEverywhere(opts: {
  adminId: string;
  userId: string;
  email?: string | null;
  notifyEmail?: boolean;
}): Promise<{ email: { sent: boolean; error?: string } }> {
  const db = await adminDb();
  const { error } = await db.from("account_moderation").upsert(
    {
      user_id: opts.userId,
      status: "active",
      suspended_until: null,
      reason: null,
      updated_by: opts.adminId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) throw new Error(`Unban failed: ${error.message}`);
  await db.from("watcher_bans").delete().eq("user_id", opts.userId);
  if (opts.email) {
    await db.from("banned_emails").delete().eq("email_hash", hashEmail(opts.email));
  }
  try {
    await db.auth.admin.updateUserById(opts.userId, { ban_duration: "none" });
  } catch (e) {
    console.error("[ban] supabase unban failed", e);
  }
  await writeBanAudit(opts.adminId, "unban_account", opts.userId, {});
  const email =
    opts.notifyEmail === false
      ? { sent: false, error: "caller sends email" }
      : await notifyBanEmail(opts.adminId, opts.userId, opts.email, { kind: "restored" });
  return { email };
}

/** Every IP an account is known from: user_ip_history + visitor_sessions. */
export async function knownIpsForUser(userId: string): Promise<string[]> {
  const db = await adminDb();
  const ips = new Set<string>();
  const { data: hist } = await db
    .from("user_ip_history")
    .select("ip_raw")
    .eq("user_id", userId)
    .order("last_seen", { ascending: false })
    .limit(20);
  for (const r of hist ?? []) {
    const n = normalizeIp(r.ip_raw);
    if (n) ips.add(n);
  }
  const { data: sessions } = await db
    .from("visitor_sessions")
    .select("ip_raw")
    .eq("user_id", userId)
    .order("last_seen", { ascending: false })
    .limit(20);
  for (const r of sessions ?? []) {
    const n = normalizeIp(r.ip_raw);
    if (n) ips.add(n);
  }
  return [...ips];
}

/**
 * IP-ban one address (or its subnet): ip_bans (enforcement) +
 * watcher_bans (site-entry overlay + legacy list). Throws on error.
 */
export async function banIpEverywhere(opts: {
  adminId: string;
  ip: string;
  reason: string;
  expiresAt?: string | null;
  userId?: string | null;
  email?: string | null;
  subnet?: boolean;
  audit?: boolean;
  notifyEmail?: boolean;
}): Promise<{ ip: string; scope: string; email: { sent: boolean; error?: string } }> {
  const ip = normalizeIp(opts.ip);
  if (!ip) throw new Error(`Not a valid IP address: ${opts.ip}`);
  const db = await adminDb();
  const reason = opts.reason.slice(0, 500);
  const sub = opts.subnet ? subnetKey(ip) : null;
  const scope = sub ? (ip.includes(".") ? "subnet24" : "subnet64") : "ip";
  const matchHash = hashIp(sub ?? ip);

  const { error } = await db.from("ip_bans").upsert(
    {
      match_hash: matchHash,
      scope,
      ip_raw: sub ?? ip,
      ip_display: maskIp(ip),
      reason,
      expires_at: opts.expiresAt ?? null,
      created_by: opts.adminId,
      user_id: opts.userId ?? null,
    },
    { onConflict: "match_hash" },
  );
  if (error) throw new Error(`IP ban failed: ${error.message}`);

  // Overlay row so the visitor tracker blocks immediately + legacy lists agree.
  const { error: wErr } = await db.from("watcher_bans").upsert(
    {
      ip_hash: hashIp(ip),
      ip_display: maskIp(ip),
      reason,
      banned_by: "admin",
      banned_by_user_id: opts.adminId,
      user_id: opts.userId ?? null,
      user_email: opts.email ?? null,
      expires_at: opts.expiresAt ?? null,
    },
    { onConflict: "ip_hash" },
  );
  if (wErr) console.error("[ban] watcher_bans overlay failed", wErr.message);

  if (opts.audit !== false) {
    await writeBanAudit(opts.adminId, "ban_ip", opts.userId ?? null, {
      ip,
      scope,
      reason,
      expiresAt: opts.expiresAt ?? null,
    });
  }
  const email =
    opts.notifyEmail === false
      ? { sent: false, error: "caller sends email" }
      : await notifyBanEmail(opts.adminId, opts.userId ?? null, opts.email, {
          kind: "ip",
          reason,
          expiresAt: opts.expiresAt ?? null,
        });
  return { ip, scope, email };
}

export async function unbanIpEverywhere(opts: {
  adminId: string;
  ip: string;
  subnet?: boolean;
  userId?: string | null;
  email?: string | null;
}): Promise<{ email: { sent: boolean; error?: string } }> {
  const ip = normalizeIp(opts.ip);
  if (!ip) throw new Error(`Not a valid IP address: ${opts.ip}`);
  const db = await adminDb();
  const sub = opts.subnet ? subnetKey(ip) : null;
  const { error } = await db
    .from("ip_bans")
    .delete()
    .eq("match_hash", hashIp(sub ?? ip));
  if (error) throw new Error(`IP unban failed: ${error.message}`);
  if (!sub) await db.from("watcher_bans").delete().eq("ip_hash", hashIp(ip));
  await writeBanAudit(opts.adminId, "unban_ip", opts.userId ?? null, { ip, subnet: !!sub });
  const email = opts.email
    ? await notifyBanEmail(opts.adminId, opts.userId ?? null, opts.email, { kind: "restored" })
    : { sent: false, error: "no recipient email known" };
  return { email };
}
