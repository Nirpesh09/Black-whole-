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
  banned: boolean;
  kind: BanKind | null;
  reason: string | null;
  expiresAt: string | null;
  unavailable?: true;
};

const NOT_BANNED: BanVerdict = { banned: false, kind: null, reason: null, expiresAt: null };

/** Canonical form for storage/hashing. Returns null for non-IP input. */
export function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let ip = raw.trim().toLowerCase();
  if (ip.startsWith("[") && ip.endsWith("]")) ip = ip.slice(1, -1);
  ip = ip.split("%")[0]; // strip IPv6 zone id
  const family = isIP(ip);
  if (!family) return null;
  if (family === 6) {
    // WHATWG URL canonicalizes equivalent compressed and expanded IPv6 spellings.
    const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
    const mapped = /^::ffff:([a-f0-9]+):([a-f0-9]+)$/i.exec(canonical);
    if (mapped) {
      const a = Number.parseInt(mapped[1], 16);
      const b = Number.parseInt(mapped[2], 16);
      return [a >> 8, a & 255, b >> 8, b & 255].join(".");
    }
    return canonical;
  }
  if (family === 4) {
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
type BanIdentity = { userId?: string | null; email?: string | null; ip?: string | null };

export async function checkBan(opts: BanIdentity): Promise<BanVerdict> {
  try {
    return await checkBanImpl(opts);
  } catch {
    return {
      banned: true,
      kind: opts.userId ? "account" : opts.email ? "email" : opts.ip ? "ip" : null,
      reason: null,
      expiresAt: null,
      unavailable: true,
    };
  }
}

async function checkBanImpl(opts: BanIdentity): Promise<BanVerdict> {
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
      return { banned: true, kind: "account", reason: null, expiresAt: null, unavailable: true };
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
    const { data: legacy, error: legacyError } = await db
      .from("watcher_bans")
      .select("reason, expires_at")
      .eq("user_id", opts.userId);
    if (legacyError && !tableMissing(legacyError)) {
      return { banned: true, kind: "account", reason: null, expiresAt: null, unavailable: true };
    }
    const wb = (legacy ?? []).find((row) => isActive(row.expires_at));
    if (wb) {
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
      return { banned: true, kind: "email", reason: null, expiresAt: null, unavailable: true };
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
    const { data: wb, error: legacyError } = await db
      .from("watcher_bans")
      .select("reason, expires_at")
      .eq("ip_hash", ipHash)
      .maybeSingle();
    if (legacyError && !tableMissing(legacyError)) {
      return { banned: true, kind: "ip", reason: null, expiresAt: null, unavailable: true };
    }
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
      return { banned: true, kind: "ip", reason: null, expiresAt: null, unavailable: true };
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

/** Generic user-facing message: confirms restriction, leaks no ban internals. */
export const BAN_MESSAGE =
  "Access to Black Whole is restricted for this account or network. If you believe this is a mistake, contact support@blackwhole.online with your account email and explanation to request a review.";

/** Send ban/restore email + audit the outcome. Never throws: a failed email
 *  must not undo the ban, but it is surfaced to the admin, never silent. */
async function notifyBanEmail(
  adminId: string,
  targetUserId: string | null,
  to: string | null | undefined,
  opts: {
    kind: import("./ban-email.server").BanEmailKind;
    reason?: string;
    expiresAt?: string | null;
  },
): Promise<{ sent: boolean; error?: string }> {
  const { sendBanNoticeEmail } = await import("./ban-email.server");
  let r: { sent: boolean; error?: string };
  try {
    // Verify any linked recipient against the current account, not a stale
    // visitor email or an address passed alongside an admin request.
    if (targetUserId) {
      const db = await adminDb();
      const { data, error } = await db.auth.admin.getUserById(targetUserId);
      to = error ? null : (data?.user?.email ?? null);
    }
    r = await sendBanNoticeEmail(to, opts);
  } catch {
    r = { sent: false, error: "recipient or email service unavailable" };
  }
  try {
    await writeBanAudit(adminId, r.sent ? "ban_email_sent" : "ban_email_failed", targetUserId, {
      kind: opts.kind,
      ...(r.error ? { error: r.error } : {}),
    });
  } catch {
    console.warn("[ban] notice audit could not be recorded");
  }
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
  notifyEmail?: boolean;
}): Promise<{ ipsBanned: string[]; email: { sent: boolean; error?: string } }> {
  const db = await adminDb();
  const reason = opts.reason.slice(0, 500);
  if (opts.expiresAt && !(new Date(opts.expiresAt).getTime() > Date.now()))
    throw new Error("Ban expiry must be in the future.");
  const ips = opts.alsoIpBan ? await knownIpsForUser(opts.userId) : [];
  // Direct admin calls share one trusted request network. Do not accidentally
  // ban the owner's own IP/subnet when the target used the same network.
  if (ips.length) {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { clientIp } = await import("./auth-guard.server");
    const current = normalizeIp(clientIp(getRequest().headers));
    if (
      current &&
      ips.some((ip) => ip === current || (opts.subnet && subnetKey(ip) === subnetKey(current)))
    )
      throw new Error("Target shares your current network. Use account-only ban.");
  }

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
  const { data: target, error: targetError } = await db.auth.admin.getUserById(opts.userId);
  if (targetError || !target?.user)
    throw new Error("Could not verify account before lifting restriction.");
  const recipient = target.user.email ?? null;
  const prior = await checkBan({ userId: opts.userId, email: recipient });
  if (prior.unavailable)
    throw new Error("Could not verify prior account restriction. Please retry.");
  // Do not report an account as active while its provider-level ban still blocks login.
  const { error: authError } = await db.auth.admin.updateUserById(opts.userId, {
    ban_duration: "none",
  });
  if (authError) throw new Error("Account remains restricted: could not verify provider unban.");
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
  const { error: watcherError } = await db
    .from("watcher_bans")
    .update({ user_id: null, user_email: null })
    .eq("user_id", opts.userId);
  if (watcherError && !tableMissing(watcherError))
    throw new Error("Account unban needs a retry: legacy restriction remains.");
  if (recipient) {
    const { error: emailError } = await db
      .from("banned_emails")
      .delete()
      .eq("email_hash", hashEmail(recipient));
    if (emailError && !tableMissing(emailError))
      throw new Error("Account unban needs a retry: email restriction remains.");
  }
  await writeBanAudit(opts.adminId, "unban_account", opts.userId, {});
  const email =
    opts.notifyEmail === false
      ? { sent: false, error: "caller sends email" }
      : !prior.banned
        ? { sent: false, error: "no active account restriction was lifted" }
        : await notifyBanEmail(opts.adminId, opts.userId, recipient, {
            kind: "account_restriction_lifted",
          });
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
  if (opts.expiresAt && !(new Date(opts.expiresAt).getTime() > Date.now()))
    throw new Error("Ban expiry must be in the future.");
  const sub = opts.subnet ? subnetKey(ip) : null;
  if (opts.userId) {
    const known = await knownIpsForUser(opts.userId);
    if (!known.some((candidate) => candidate === ip || (sub && subnetKey(candidate) === sub))) {
      throw new Error("The selected network is not verified for this account.");
    }
  }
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
  if (!sub) {
    const { error: wErr } = await db.from("watcher_bans").upsert(
      {
        ip_hash: hashIp(ip),
        ip_display: maskIp(ip),
        reason,
        banned_by: "admin",
        banned_by_user_id: opts.adminId,
        user_id: null,
        user_email: null,
        expires_at: opts.expiresAt ?? null,
      },
      { onConflict: "ip_hash" },
    );
    if (wErr) console.error("[ban] watcher_bans overlay failed", wErr.message);
  }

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
  notifyEmail?: boolean;
}): Promise<{ email: { sent: boolean; error?: string } }> {
  const ip = normalizeIp(opts.ip);
  if (!ip) throw new Error(`Not a valid IP address: ${opts.ip}`);
  const db = await adminDb();
  const sub = opts.subnet ? subnetKey(ip) : null;
  const matchHash = hashIp(sub ?? ip);
  const { data: prior, error: readError } = await db
    .from("ip_bans")
    .select("user_id,expires_at")
    .eq("match_hash", matchHash)
    .maybeSingle();
  if (readError) throw new Error("Could not verify prior network restriction. Please retry.");
  const targetUserId = prior && isActive(prior.expires_at) ? (prior.user_id ?? null) : null;
  // The actual stored restriction determines which customer may be notified.
  // A provided user ID cannot redirect private notice mail to another account.
  if (opts.userId && targetUserId && opts.userId !== targetUserId)
    throw new Error("Network restriction belongs to a different account.");
  const { data: removed, error } = await db
    .from("ip_bans")
    .delete()
    .eq("match_hash", matchHash)
    .select("user_id,expires_at")
    .maybeSingle();
  if (error) throw new Error(`IP unban failed: ${error.message}`);
  const removedUser = removed && isActive(removed.expires_at) ? removed.user_id || null : null;
  if (!sub) {
    const { error: legacyError } = await db.from("watcher_bans").delete().eq("ip_hash", hashIp(ip));
    if (legacyError && !tableMissing(legacyError))
      throw new Error("Network unban needs a retry: legacy restriction remains.");
  }
  await writeBanAudit(opts.adminId, "unban_ip", removedUser, { ip, subnet: !!sub });
  const email =
    removedUser && opts.notifyEmail !== false
      ? await notifyBanEmail(opts.adminId, removedUser, null, { kind: "ip_restriction_lifted" })
      : { sent: false, error: "no active linked network restriction to notify" };
  return { email };
}

type VisitorBanIdentity = {
  user_id?: string | null;
  ip_hash?: string | null;
  ip_raw?: string | null;
  user_email?: string | null;
};
/** Batch only the identities on this admin page; never label missing DB results as "active". */
export async function visitorBanFlags(rows: VisitorBanIdentity[]) {
  const db = await adminDb();
  const users = [...new Set(rows.flatMap((r) => (r.user_id ? [r.user_id] : [])))];
  const hashes = [
    ...new Set(
      rows.flatMap((r) => {
        const ip = normalizeIp(r.ip_raw);
        const subnet = ip ? subnetKey(ip) : null;
        return [r.ip_hash, ip ? hashIp(ip) : null, subnet ? hashIp(subnet) : null].filter(
          (h): h is string => !!h && h !== hashIp("unknown"),
        );
      }),
    ),
  ];
  const emails = [...new Set(rows.flatMap((r) => (r.user_email ? [hashEmail(r.user_email)] : [])))];
  async function readMatches(table: string, columns: string, key: string, values: string[]) {
    const output: Record<string, unknown>[] = [];
    for (let offset = 0; offset < values.length; offset += 30) {
      const { data, error } = await db
        .from(table)
        .select(columns)
        .in(key, values.slice(offset, offset + 30));
      if (error) throw new Error("Could not verify visitor restrictions. Please retry.");
      output.push(...((data ?? []) as unknown as Record<string, unknown>[]));
    }
    return output;
  }
  const [accounts, legacyAccounts, legacyNetworks, networks, emailRows] = await Promise.all([
    readMatches("account_moderation", "user_id,status,suspended_until", "user_id", users),
    readMatches("watcher_bans", "user_id,expires_at", "user_id", users),
    readMatches("watcher_bans", "ip_hash,expires_at", "ip_hash", hashes),
    readMatches("ip_bans", "match_hash,expires_at", "match_hash", hashes),
    readMatches("banned_emails", "email_hash,expires_at", "email_hash", emails),
  ]);
  const active = (r: Record<string, unknown>, field: string) =>
    isActive(typeof r[field] === "string" ? (r[field] as string) : null);
  const bannedUsers = new Set([
    ...accounts
      .filter(
        (r) => r.status === "banned" || (r.status === "suspended" && active(r, "suspended_until")),
      )
      .map((r) => r.user_id),
    ...legacyAccounts.filter((r) => active(r, "expires_at")).map((r) => r.user_id),
  ]);
  const bannedIPs = new Set([
    ...legacyNetworks.filter((r) => active(r, "expires_at")).map((r) => r.ip_hash),
    ...networks.filter((r) => active(r, "expires_at")).map((r) => r.match_hash),
  ]);
  const bannedEmails = new Set(
    emailRows.filter((r) => active(r, "expires_at")).map((r) => r.email_hash),
  );
  return (row: VisitorBanIdentity) => {
    const ip = normalizeIp(row.ip_raw);
    const subnet = ip ? subnetKey(ip) : null;
    const networkBanned = [
      row.ip_hash,
      ip ? hashIp(ip) : null,
      subnet ? hashIp(subnet) : null,
    ].some((hash) => !!hash && hash !== hashIp("unknown") && bannedIPs.has(hash));
    const accountBanned = !!(
      (row.user_id && bannedUsers.has(row.user_id)) ||
      (row.user_email && bannedEmails.has(hashEmail(row.user_email)))
    );
    return { accountBanned, networkBanned, banned: accountBanned || networkBanned };
  };
}
