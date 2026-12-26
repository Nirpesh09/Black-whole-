// Watcher server functions: visitor tracking, error reporting, ban management.
// Public functions (track/report/check) need NO sign-in — every visitor is tracked.
// Admin functions require the admin role (assertAdmin).

import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { assertAdmin } from "./admin.server";
import { watcherRoute, watcherMessage, watcherReferrer, watcherAction } from "./watcher-privacy";
import {
  watcherDb,
  hashIp,
  maskIp,
  getClientIp,
  parseUserAgent,
  sendWatcherAlert,
  escapeHtml,
} from "./watcher.server";

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

// ─── Public: track visitor (no auth required) ───────────────────────────────

const trackInput = z.object({
  userAgent: z.string().max(500).optional().default(""),
  url: z.string().max(500).optional().default(""),
  // The id this browser got back from its first call. Anonymous visitors
  // can only continue a session by presenting it.
  sessionId: z.string().uuid().optional(),
  // NOTE (audit 2.1): no identity fields. An earlier version accepted
  // caller-supplied userId/displayName/userEmail and wrote them into
  // visitor_sessions — spoofable analytics attribution. Identity is now
  // resolved server-side from the session below; anonymous visitors are
  // stored with nulls. Unknown keys are stripped by zod, so older clients
  // that still send those fields keep working.
});

export const trackVisitor = createServerFn({ method: "POST" })
  .inputValidator(trackInput)
  .handler(async ({ data }) => {
    sweepRateLimitBuckets();
    // Rate-limit by nothing yet (no IP until we read it) — use a loose global bucket.
    const req = getRequest();
    const ip = getClientIp(req);
    const verdict = await (
      await import("@/lib/rate-limit-shared.server")
    ).checkRateLimitShared(req, { limit: 60, windowMs: 60_000, scope: "watcher-track" });
    if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

    const db = watcherDb();
    const ipHash = hashIp(ip);
    const ua = clip(data.userAgent, 500) || req.headers.get("user-agent") || "";
    const parsed = parseUserAgent(ua);

    // Identity resolved server-side from the session, never trusted from
    // client input (same pattern as checkBanStatus below).
    let sessionUserId: string | null = null;
    let sessionEmail: string | null = null;
    let sessionDisplayName: string | null = null;
    try {
      const { userClientFromRequest } = await import("@/lib/agent-auth.server");
      const supabase = userClientFromRequest(req);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      sessionUserId = user?.id ?? null;
      sessionEmail = user?.email ?? null;
      const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
      const displayName = meta.display_name ?? meta.full_name;
      sessionDisplayName = typeof displayName === "string" ? clip(displayName, 200) : null;
    } catch {
      sessionUserId = null;
      sessionEmail = null;
      sessionDisplayName = null;
    }

    // Upsert: find today's session for this IP hash, else create.
    // A shared network address never lets one visitor update another's
    // session: signed-in visitors match only their own row.
    const sessionQuery = db.from("visitor_sessions").select("id, page_views").eq("ip_hash", ipHash);
    // Anonymous visitors on one network address are told apart by the
    // unguessable session id their own browser holds; without it a new
    // session starts, so nobody can touch another visitor's record.
    const { data: existing } = sessionUserId
      ? await sessionQuery
          .eq("user_id", sessionUserId)
          .order("last_seen", { ascending: false })
          .limit(1)
          .maybeSingle()
      : data.sessionId
        ? await sessionQuery.eq("id", data.sessionId).is("user_id", null).maybeSingle()
        : { data: null };

    let sessionId: string;
    if (existing) {
      sessionId = existing.id;
      await db
        .from("visitor_sessions")
        .update({
          last_seen: new Date().toISOString(),
          page_views: (existing.page_views || 1) + 1,
          user_agent: ua || undefined,
          user_id: sessionUserId || undefined,
          display_name: sessionDisplayName || undefined,
          user_email: sessionEmail || undefined,
          ip_raw: ip, // backfill for sessions created before ip_raw existed
        })
        .eq("id", sessionId);
    } else {
      const { data: created, error } = await db
        .from("visitor_sessions")
        .insert({
          ip_hash: ipHash,
          ip_display: maskIp(ip),
          ip_raw: ip,
          user_agent: ua,
          browser: parsed.browser,
          os: parsed.os,
          device: parsed.device,
          user_id: sessionUserId || null,
          display_name: sessionDisplayName || null,
          user_email: sessionEmail || null,
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      sessionId = created.id;
    }

    // Ban check by IP hash AND by user account (signed-in users).
    // Piggybacked here to save a round-trip.
    const { data: ipBan } = await db
      .from("watcher_bans")
      .select("reason, expires_at")
      .eq("ip_hash", ipHash)
      .maybeSingle();

    let accountBan: { reason: string; expires_at: string | null } | null = null;
    if (sessionUserId) {
      const { data: ab } = await db
        .from("watcher_bans")
        .select("reason, expires_at")
        .eq("user_id", sessionUserId)
        .maybeSingle();
      accountBan = ab;
    }

    const isActive = (b: { expires_at: string | null } | null) =>
      !!b && (!b.expires_at || new Date(b.expires_at) > new Date());
    const activeBan = isActive(ipBan) ? ipBan : isActive(accountBan) ? accountBan : null;

    // Ban reasons are admin-only notes; the public response only says whether a ban applies.
    return { sessionId, banned: !!activeBan, banReason: null };
  });

// ─── Public: check ban status ───────────────────────────────────────────────
// Note: the userId is resolved server-side from the auth session, never trusted
// from client input (prevents probing ban status of arbitrary users).

export const checkBanStatus = createServerFn({ method: "GET" }).handler(async () => {
  const req = getRequest();
  const { checkBan } = await import("./ban-enforcement.server");
  const { clientIp, createPublicAuthClient } = await import("./auth-guard.server");
  const net = await checkBan({ ip: clientIp(req.headers) });
  if (net.unavailable) throw new Error("Could not verify access. Please retry.");
  if (net.banned) return { banned: true, reason: null, expiresAt: net.expiresAt, userId: null };
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return { banned: false, reason: null, expiresAt: null, userId: null };
  const supabase = await createPublicAuthClient();
  const { data, error } = await supabase.auth.getClaims(token);
  if (error?.code === "user_banned")
    return { banned: true, reason: null, expiresAt: null, userId: null };
  if (error || !data?.claims?.sub) throw new Error("Could not verify access. Please retry.");
  const verdict = await checkBan({
    userId: data.claims.sub,
    email: typeof data.claims.email === "string" ? data.claims.email : null,
  });
  if (verdict.unavailable) throw new Error("Could not verify access. Please retry.");
  return {
    banned: verdict.banned,
    reason: null,
    expiresAt: verdict.expiresAt,
    userId: data.claims.sub,
  };
});

// ─── Public: report an error ────────────────────────────────────────────────

const errorInput = z.object({
  errorType: z.enum([
    "js_error",
    "api_error",
    "crash",
    "preview_fail",
    "auth_error",
    "agent_stall",
    "agent_failure",
    "other",
  ]),
  message: z.string().min(1).max(1000),
  stack: z.string().max(4000).optional(),
  url: z.string().max(500).optional(),
  sessionId: z.string().uuid().optional(),
});

/** Noise that is never our bug — skip silently. */
const ERROR_NOISE = [
  /ResizeObserver loop/i,
  /chrome-extension:|moz-extension:|safari-extension:/i,
  /Script error\.?$/i,
  /AbortError|signal is aborted/i,
  /googletag|adsbygoogle|pagead|doubleclick/i,
  /turnstile|challenges\.cloudflare/i,
];

/**
 * Attempt an automated recovery for known error types.
 * Returns a human-readable result, or null if no fix applies.
 */
function attemptAutoFix(errorType: string, message: string): string | null {
  if (errorType === "preview_fail") {
    return "Watcher noted preview-server failure; flagged for preview readiness-probe review. No code change attempted automatically.";
  }
  if (/ChunkLoadError|Loading chunk .* failed|dynamically imported module/i.test(message)) {
    return "Stale deploy chunk — self-heals on page reload. No action needed.";
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(message)) {
    return "Network-level failure (visitor offline or navigated away). Not an app bug.";
  }
  if (errorType === "agent_stall") {
    return "Agent stream went silent for 90s; client attempted one automatic retry. Check AI provider latency and gateway timeouts.";
  }
  if (errorType === "agent_failure") {
    return "Agent run failed; flagged for root-cause investigation. Check build-chat logs.";
  }
  return null;
}

export const reportWatcherError = createServerFn({ method: "POST" })
  .inputValidator(errorInput)
  .handler(async ({ data }) => {
    const req = getRequest();
    sweepRateLimitBuckets();
    const verdict = await (
      await import("@/lib/rate-limit-shared.server")
    ).checkRateLimitShared(req, { limit: 20, windowMs: 60_000, scope: "watcher-error" });
    if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

    const message = watcherMessage(data.message);
    const url = data.url ? watcherRoute(data.url) : null;
    if (message === "Ignored browser noise" || ERROR_NOISE.some((re) => re.test(message)))
      return { logged: false, reason: "noise" };

    const db = watcherDb();
    // Only link the error to a visitor session the caller actually owns; an
    // unowned id is dropped (the error is still logged, just unattributed).
    const ownedSession =
      data.sessionId && (await callerOwnsSession(db, req, data.sessionId)) ? data.sessionId : null;
    const autoFix = attemptAutoFix(data.errorType, message);

    const { data: row, error } = await db
      .from("watcher_errors")
      .insert({
        visitor_id: ownedSession,
        error_type: data.errorType,
        message,
        stack: null,
        url,
        auto_fix_attempted: !!autoFix,
        auto_fix_result: autoFix,
        notified_admin: false,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    // Only a signed-in person's report reaches the agent queue and the
    // owner's inbox. Anonymous reports are stored for review and nothing
    // more, so a stranger cannot trigger alerts or feed text to the agent.
    let signedIn = false;
    try {
      const { userClientFromRequest } = await import("@/lib/agent-auth.server");
      const {
        data: { user },
      } = await userClientFromRequest(req).auth.getUser();
      signedIn = !!user?.id;
    } catch {
      signedIn = false;
    }
    if (!signedIn) return { logged: true, autoFix };

    // Queue for the AI agent: every error gets investigated/fixed without
    // waiting for Nirpesh. Status starts as 'pending'.
    try {
      await db.from("watcher_agent_queue").insert({
        error_id: row.id,
        error_summary: `[${data.errorType}] ${message.slice(0, 300)}`,
        url,
        status: "pending",
      });
    } catch (qErr) {
      console.warn("Watcher: agent queue insert failed:", qErr);
    }

    // Notify the owner about EVERY error (not just critical ones).
    // De-duplicated: max 1 email per error signature per hour to avoid spam.
    const signature = `${data.errorType}:${message.slice(0, 200)}`;
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { data: recentNotified } = await db
      .from("watcher_errors")
      .select("message, visitor_id")
      .eq("error_type", data.errorType)
      .eq("notified_admin", true)
      .gte("created_at", hourAgo)
      .limit(25);
    // Only an alert from the same reporter suppresses this one, so a public
    // caller cannot pre-send a signature to silence other visitors' alerts.
    const alreadySent = (recentNotified || []).some(
      (r: { message: string; visitor_id: string | null }) =>
        !!ownedSession &&
        r.visitor_id === ownedSession &&
        `${data.errorType}:${(r.message || "").slice(0, 200)}` === signature,
    );
    if (!alreadySent) {
      const page = url ?? "unknown page";
      // Security (warning, 2026-12-03): reportWatcherError is public
      // (no sign-in) and `message`/`url` are caller-supplied — escape
      // them before they reach the owner's HTML alert email, or anyone
      // could inject markup into it.
      await sendWatcherAlert(
        `👁️ Watcher: ${data.errorType} on Black Whole`,
        `<p><strong>Type:</strong> ${escapeHtml(data.errorType)}</p>
         <p><strong>Page:</strong> ${escapeHtml(page)}</p>
         <p><strong>Message:</strong> ${escapeHtml(message.slice(0, 300))}</p>
         ${autoFix ? `<p><strong>Auto-fix:</strong> ${escapeHtml(autoFix)}</p>` : ""}
         <p style="color:#888;font-size:12px;">Queued for AI agent investigation.</p>`,
      );
      await db.from("watcher_errors").update({ notified_admin: true }).eq("id", row.id);
    }

    return { logged: true, autoFix };
  });

// ─── Admin: list visitors ───────────────────────────────────────────────────

export const listVisitors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: any) =>
    z
      .object({
        limit: z.number().int().min(1).max(200).default(50),
        offset: z.number().int().min(0).default(0),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();
    // Admin sees FULL details: raw IP, full user agent, account linkage.
    const {
      data: rows,
      error,
      count,
    } = await db
      .from("visitor_sessions")
      .select(
        "id, ip_hash, ip_raw, ip_display, user_agent, browser, os, device, country, city, first_seen, last_seen, page_views, risk_score, user_id",
        { count: "exact" },
      )
      .order("last_seen", { ascending: false })
      .range(data.offset, data.offset + data.limit - 1);
    if (error) throw new Error(error.message);

    const { visitorBanFlags } = await import("./ban-enforcement.server");
    const flags = await visitorBanFlags(rows ?? []);

    return {
      total: count || 0,
      visitors: (rows || []).map((r: Record<string, unknown>) => ({
        ...r,
        // Full IP for admin (falls back to masked display for old rows).
        ip: (r.ip_raw as string) || (r.ip_display as string) || "—",
        signedIn: !!r.user_id,
        ...flags({ user_id: r.user_id as string | null, ip_hash: r.ip_hash as string | null, ip_raw: r.ip_raw as string | null }),
      })),
    };
  });

// ─── Admin: list errors ─────────────────────────────────────────────────────

export const listWatcherErrors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: any) =>
    z.object({ limit: z.number().int().min(1).max(200).default(50) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();
    const { data: rows, error } = await db
      .from("watcher_errors")
      .select(
        "id, error_type, message, url, auto_fix_attempted, auto_fix_result, notified_admin, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw new Error(error.message);
    return { errors: rows || [] };
  });

// ─── Admin: list bans ───────────────────────────────────────────────────────

export const listBans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();
    const { data: rows, error } = await db
      .from("watcher_bans")
      .select("id, ip_hash, ip_display, reason, banned_by, expires_at, created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const now = new Date();
    return {
      bans: (rows || []).map((b: Record<string, unknown>) => ({
        ...b,
        active: !b.expires_at || new Date(b.expires_at as string) > now,
      })),
    };
  });

// ─── Admin: ban / unban ─────────────────────────────────────────────────────

const banInput = z.object({
  ipHash: z.string().min(10).max(128),
  reason: z.string().min(1).max(500),
  expiresAt: z.string().datetime().optional(),
  userEmail: z.string().email().max(200).optional(),
  userId: z.string().uuid().optional(),
  banAccount: z.boolean().optional().default(false),
});

export const banVisitor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(banInput)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();

    // Look up the visitor for display info.
    const { data: session } = await db
      .from("visitor_sessions")
      .select("ip_display, ip_raw, user_id, user_email")
      .eq("ip_hash", data.ipHash)
      .order("last_seen", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!session || (data.userId && data.userId !== session.user_id))
      throw new Error("Could not verify the selected visitor.");
    if (data.expiresAt && !(Date.parse(data.expiresAt) > Date.now()))
      throw new Error("Ban expiry must be in the future.");
    const linkedUserId = session.user_id as string | null;
    if (data.banAccount && !linkedUserId) throw new Error("No verified account for this visitor.");
    const targetUserId = data.banAccount ? linkedUserId : null;
    let recipient: string | null = null;
    if (linkedUserId) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const user = await supabaseAdmin.auth.admin.getUserById(linkedUserId);
      recipient = user.error ? null : (user.data.user?.email ?? null);
    }
    if (data.ipHash === hashIp("unknown")) throw new Error("Cannot ban an unknown network.");
    const { clientIp } = await import("./auth-guard.server");
    const ip = clientIp(getRequest().headers);
    if (ip && hashIp(ip) === data.ipHash) throw new Error("Cannot ban your own network.");
    if (targetUserId) {
      if (targetUserId === context.userId) throw new Error("Cannot ban your own account.");
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: role, error } = await supabaseAdmin.rpc("staff_role", {
        _user_id: targetUserId,
      });
      if (error || role) throw new Error("Cannot ban a staff account or verify this account.");
    }

    const { normalizeIp, banIpEverywhere, banAccountEverywhere, writeBanAudit } =
      await import("./ban-enforcement.server");
    const rawIp = normalizeIp(session.ip_raw);
    if (rawIp) {
      // Canonical network enforcement; legacy overlay is network-only.
      await banIpEverywhere({
        adminId: context.userId,
        ip: rawIp,
        reason: data.reason,
        expiresAt: data.expiresAt || null,
        userId: linkedUserId,
        email: recipient,
        audit: false,
        notifyEmail: false,
      });
    } else {
      const { error } = await db.from("watcher_bans").upsert(
        {
          ip_hash: data.ipHash,
          ip_display: session.ip_display ?? null,
          reason: data.reason,
          banned_by: "admin",
          banned_by_user_id: context.userId,
          user_id: null,
          user_email: null,
          expires_at: data.expiresAt || null,
        },
        { onConflict: "ip_hash" },
      );
      if (error) throw new Error(error.message);
    }
    if (targetUserId) {
      await banAccountEverywhere({
        adminId: context.userId,
        userId: targetUserId,
        email: recipient,
        reason: data.reason,
        expiresAt: data.expiresAt || null,
        alsoIpBan: false,
        notifyEmail: false,
      });
    }
    await writeBanAudit(context.userId, targetUserId ? "ban_account_ip" : "ban_ip", targetUserId, {
      ipHash: data.ipHash,
      reason: data.reason,
      expiresAt: data.expiresAt || null,
      via: "watcher",
    });

    // Email the user the full ban notice if we know their address.
    // Recipient comes from the server-recorded session identity, never from the request.
    const { sendBanNoticeEmail } = await import("./ban-email.server");
    const { writeBanAudit: auditEmail } = await import("./ban-enforcement.server");
    const noticeKind = targetUserId && rawIp ? "account_ip" : targetUserId ? "account" : "ip";
    const email =
      rawIp || targetUserId
        ? await sendBanNoticeEmail(recipient, {
            kind: noticeKind,
            reason: data.reason,
            expiresAt: data.expiresAt || null,
          })
        : { sent: false, error: "no verified network to notify" };
    await auditEmail(
      context.userId,
      email.sent ? "ban_email_sent" : "ban_email_failed",
      targetUserId,
      {
        kind: noticeKind,
        via: "watcher",
        ...(email.error ? { error: email.error } : {}),
      },
    );

    await sendWatcherAlert(
      `🔨 Watcher: visitor banned by admin`,
      `<p><strong>IP:</strong> ${escapeHtml(session?.ip_raw || session?.ip_display || data.ipHash.slice(0, 12) + "…")}</p>
       ${targetUserId ? `<p><strong>Account:</strong> also banned (user_id)</p>` : ""}
       <p><strong>Reason:</strong> ${escapeHtml(data.reason)}</p>
       <p><strong>Expires:</strong> ${escapeHtml(data.expiresAt || "permanent")}</p>`,
    );

    return { ok: true, bannedAccount: !!targetUserId, email };
  });

export const unbanVisitor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({ ipHash: z.string().min(10).max(128), userId: z.string().uuid().optional() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();
    const { data: session, error: lookupError } = await db
      .from("visitor_sessions")
      .select("ip_raw")
      .eq("ip_hash", data.ipHash)
      .order("last_seen", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lookupError) throw new Error("Could not verify the selected network.");
    const { normalizeIp, unbanIpEverywhere, writeBanAudit } =
      await import("./ban-enforcement.server");
    const rawIp = normalizeIp(session?.ip_raw);
    if (rawIp && (hashIp(rawIp) === data.ipHash || hashIp(String(session?.ip_raw)) === data.ipHash)) {
      const result = await unbanIpEverywhere({ adminId: context.userId, ip: rawIp });
      if (hashIp(rawIp) !== data.ipHash) {
        const { error: legacyError } = await db.from("watcher_bans").delete().eq("ip_hash", data.ipHash);
        if (legacyError) throw new Error("Could not remove the legacy network restriction.");
      }
      return { ok: true, email: result.email };
    }
    // Legacy hash-only restriction. Do not modify an account or guess a recipient.
    const { error } = await db.from("watcher_bans").delete().eq("ip_hash", data.ipHash);
    if (error) throw new Error(error.message);
    await writeBanAudit(context.userId, "unban_ip", null, { ipHash: data.ipHash, via: "watcher" });
    return {
      ok: true,
      email: { sent: false, error: "no verified linked network restriction to notify" },
    };
  });

// ─── Admin: AI activity analysis + auto-ban ─────────────────────────────────

const SUSPICIOUS_UA = [
  /sqlmap/i,
  /nikto/i,
  /nmap/i,
  /masscan/i,
  /hydra/i,
  /burp/i,
  /acunetix/i,
  /nessus/i,
  /zgrab/i,
  /censys/i,
];

export const analyzeVisitor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: any) => z.object({ visitorId: z.string().uuid() }).parse(d || {}))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();

    const { data: visitor, error } = await db
      .from("visitor_sessions")
      .select("*")
      .eq("id", data.visitorId)
      .single();
    if (error || !visitor) throw new Error("Visitor not found");

    let score = 0;
    const signals: string[] = [];
    const now = Date.now();

    // 1. Request velocity: page views vs session age.
    const ageMin = Math.max(1, (now - new Date(visitor.first_seen).getTime()) / 60000);
    const viewsPerMin = (visitor.page_views || 1) / ageMin;
    if (viewsPerMin > 60) {
      score += 40;
      signals.push(`Extreme request rate: ${viewsPerMin.toFixed(0)}/min`);
    } else if (viewsPerMin > 20) {
      score += 20;
      signals.push(`High request rate: ${viewsPerMin.toFixed(0)}/min`);
    }

    // 2. Error spam in the last 10 minutes.
    const tenMinAgo = new Date(now - 10 * 60 * 1000).toISOString();
    const { count: errCount } = await db
      .from("watcher_errors")
      .select("id", { count: "exact", head: true })
      .eq("visitor_id", visitor.id)
      .gte("created_at", tenMinAgo);
    if ((errCount || 0) > 20) {
      score += 30;
      signals.push(`Error spam: ${errCount} errors in 10 min`);
    } else if ((errCount || 0) > 5) {
      score += 10;
      signals.push(`${errCount} errors in 10 min`);
    }

    // 3. Known attack tooling in user agent.
    const ua: string = visitor.user_agent || "";
    if (SUSPICIOUS_UA.some((re) => re.test(ua))) {
      score += 40;
      signals.push("Attack-tool user agent detected");
    }

    // 4. Missing/empty user agent (often bots).
    if (!ua || ua.length < 10) {
      score += 15;
      signals.push("Missing user agent");
    }

    score = Math.min(100, score);
    await db.from("visitor_sessions").update({ risk_score: score }).eq("id", visitor.id);

    // 5. Auto-ban at high risk.
    let autoBanned = false;
    if (score >= 80) {
      const { data: existingBan } = await db
        .from("watcher_bans")
        .select("id")
        .eq("ip_hash", visitor.ip_hash)
        .maybeSingle();
      if (!existingBan) {
        const reason = `AI Watcher auto-ban (risk ${score}/100): ${signals.join("; ")}`;
        await db.from("watcher_bans").insert({
          ip_hash: visitor.ip_hash,
          ip_display: visitor.ip_display,
          reason,
          banned_by: "ai_watcher",
        });
        autoBanned = true;
        await sendWatcherAlert(
          `🤖 Watcher AI auto-banned a visitor`,
          `<p><strong>IP:</strong> ${escapeHtml(visitor.ip_raw || visitor.ip_display || "unknown")}</p>
           <p><strong>Risk score:</strong> ${score}/100</p>
           <p><strong>Signals:</strong> ${escapeHtml(signals.join("; "))}</p>`,
        );
      }
    }

    return { riskScore: score, signals, autoBanned };
  });

// ─── Public: check if current user is admin (for admin UI gating) ────────────

export const amIAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try {
      await assertAdmin(context.supabase, context.userId);
      return { isAdmin: true };
    } catch {
      return { isAdmin: false };
    }
  });

// ─── Session ownership ──────────────────────────────────────────────────────
// A visitor session id is not a secret: it is returned to the browser and sits
// in analytics rows. The public tracking endpoints used to accept any session
// id and write events under it, so anyone who learned an id could record page
// views and actions as that visitor and skew behaviour reports or risk scores.
//
// A session is created from, and keyed to, the caller's IP hash (see
// trackVisitor). A write is therefore only accepted when the session's stored
// ip_hash matches the hash of the request making it. Signed-in visitors are
// also accepted by user id, so a phone switching networks keeps reporting.
async function callerOwnsSession(
  db: ReturnType<typeof watcherDb>,
  req: Request,
  sessionId: string,
): Promise<boolean> {
  try {
    const { data: row } = await db
      .from("visitor_sessions")
      .select("id, ip_hash, user_id")
      .eq("id", sessionId)
      .maybeSingle();
    if (!row) return false;
    if (row.ip_hash && row.ip_hash === hashIp(getClientIp(req))) return true;
    if (row.user_id) {
      try {
        const { userClientFromRequest } = await import("@/lib/agent-auth.server");
        const {
          data: { user },
        } = await userClientFromRequest(req).auth.getUser();
        if (user?.id && user.id === row.user_id) return true;
      } catch {
        return false;
      }
    }
    return false;
  } catch {
    return false;
  }
}

// ─── Public: track page view (no auth required) ──────────────────────────────

const pageViewInput = z.object({
  sessionId: z.string().uuid(),
  path: z.string().max(300),
  referrer: z.string().max(500).optional(),
  loadTimeMs: z.number().int().min(0).max(600000).optional(),
  durationMs: z.number().int().min(0).max(86400000).optional(),
});

export const trackPageView = createServerFn({ method: "POST" })
  .inputValidator(pageViewInput)
  .handler(async ({ data }) => {
    sweepRateLimitBuckets();
    const req = getRequest();
    const verdict = checkRateLimit(req, { limit: 120, windowMs: 60_000, scope: "watcher-pv" });
    if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

    const db = watcherDb();
    // Reject events for a session the caller does not own. Answer with the same
    // shape as success so the endpoint cannot be used to probe which ids exist.
    if (!(await callerOwnsSession(db, req, data.sessionId))) return { ok: true };
    const { error } = await db.from("watcher_page_views").insert({
      visitor_id: data.sessionId,
      path: watcherRoute(data.path),
      referrer: watcherReferrer(data.referrer) ?? null,
      load_time_ms: data.loadTimeMs ?? null,
      duration_ms: data.durationMs ?? null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ─── Public: track key user action (no auth required) ────────────────────────

const actionInput = z.object({
  sessionId: z.string().uuid(),
  action: z.string().max(100),
  path: z.string().max(300).optional(),
  meta: z.string().max(2000).optional(),
});

export const trackAction = createServerFn({ method: "POST" })
  .inputValidator(actionInput)
  .handler(async ({ data }) => {
    sweepRateLimitBuckets();
    const req = getRequest();
    const verdict = await (
      await import("@/lib/rate-limit-shared.server")
    ).checkRateLimitShared(req, { limit: 120, windowMs: 60_000, scope: "watcher-action" });
    if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

    const db = watcherDb();
    if (!(await callerOwnsSession(db, req, data.sessionId))) return { ok: true };
    const { error } = await db.from("watcher_actions").insert({
      visitor_id: data.sessionId,
      action: watcherAction(data.action),
      path: data.path ? watcherRoute(data.path) : null,
      meta: null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ─── Admin: overview stats ───────────────────────────────────────────────────

export const getOverviewStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const [
      { count: visitorsToday },
      { count: visitorsWeek },
      { count: pageViewsToday },
      { count: errorsToday },
      { count: activeBans },
      { count: queuePending },
      { count: actionsToday },
    ] = await Promise.all([
      db
        .from("visitor_sessions")
        .select("id", { count: "exact", head: true })
        .gte("first_seen", dayAgo),
      db
        .from("visitor_sessions")
        .select("id", { count: "exact", head: true })
        .gte("first_seen", weekAgo),
      db
        .from("watcher_page_views")
        .select("id", { count: "exact", head: true })
        .gte("created_at", dayAgo),
      db
        .from("watcher_errors")
        .select("id", { count: "exact", head: true })
        .gte("created_at", dayAgo),
      db.from("watcher_bans").select("id", { count: "exact", head: true }),
      db
        .from("watcher_agent_queue")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      db
        .from("watcher_actions")
        .select("id", { count: "exact", head: true })
        .gte("created_at", dayAgo),
    ]);

    return {
      visitorsToday: visitorsToday || 0,
      visitorsWeek: visitorsWeek || 0,
      pageViewsToday: pageViewsToday || 0,
      errorsToday: errorsToday || 0,
      activeBans: activeBans || 0,
      queuePending: queuePending || 0,
      actionsToday: actionsToday || 0,
    };
  });

// ─── Admin: top pages ────────────────────────────────────────────────────────

export const getTopPages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { limit?: number; days?: number }) =>
    z
      .object({
        limit: z.number().int().min(1).max(50).default(10),
        days: z.number().int().min(1).max(30).default(7),
      })
      .parse(d || {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();
    const since = new Date(Date.now() - data.days * 24 * 60 * 60 * 1000).toISOString();
    // Aggregate in JS (portable across PostgREST versions).
    const { data: rows, error } = await db
      .from("watcher_page_views")
      .select("path")
      .gte("created_at", since)
      .limit(10000);
    if (error) throw new Error(error.message);
    const counts = new Map<string, number>();
    for (const r of rows || []) {
      const p = ((r as { path: string }).path || "/").split("?")[0] || "/";
      counts.set(p, (counts.get(p) || 0) + 1);
    }
    const pages = [...counts.entries()]
      .map(([path, views]) => ({ path, views }))
      .sort((a, b) => b.views - a.views)
      .slice(0, data.limit);
    return { pages };
  });

// ─── Admin: error rate over time (per day) ────────────────────────────────────

export const getErrorRate = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { days?: number }) =>
    z.object({ days: z.number().int().min(1).max(30).default(7) }).parse(d || {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();
    const since = new Date(Date.now() - data.days * 24 * 60 * 60 * 1000).toISOString();
    const { data: rows, error } = await db
      .from("watcher_errors")
      .select("created_at, error_type")
      .gte("created_at", since)
      .limit(10000);
    if (error) throw new Error(error.message);
    const byDay = new Map<string, { total: number; byType: Record<string, number> }>();
    for (const r of rows || []) {
      const row = r as { created_at: string; error_type: string };
      const day = (row.created_at || "").slice(0, 10);
      if (!day) continue;
      let entry = byDay.get(day);
      if (!entry) {
        entry = { total: 0, byType: {} };
        byDay.set(day, entry);
      }
      entry.total++;
      entry.byType[row.error_type] = (entry.byType[row.error_type] || 0) + 1;
    }
    const days = [...byDay.entries()]
      .map(([day, v]) => ({ day, total: v.total, byType: v.byType }))
      .sort((a, b) => a.day.localeCompare(b.day));
    return { days };
  });

// ─── Admin: slow pages (avg load time) ───────────────────────────────────────

export const getSlowPages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { limit?: number; days?: number }) =>
    z
      .object({
        limit: z.number().int().min(1).max(50).default(10),
        days: z.number().int().min(1).max(30).default(7),
      })
      .parse(d || {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();
    const since = new Date(Date.now() - data.days * 24 * 60 * 60 * 1000).toISOString();
    const { data: rows, error } = await db
      .from("watcher_page_views")
      .select("path, load_time_ms")
      .gte("created_at", since)
      .not("load_time_ms", "is", null)
      .limit(10000);
    if (error) throw new Error(error.message);
    const agg = new Map<string, { sum: number; n: number; max: number }>();
    for (const r of rows || []) {
      const row = r as { path: string; load_time_ms: number };
      const p = (row.path || "/").split("?")[0] || "/";
      let e = agg.get(p);
      if (!e) {
        e = { sum: 0, n: 0, max: 0 };
        agg.set(p, e);
      }
      e.sum += row.load_time_ms;
      e.n++;
      if (row.load_time_ms > e.max) e.max = row.load_time_ms;
    }
    const pages = [...agg.entries()]
      .map(([path, e]) => ({ path, avgMs: Math.round(e.sum / e.n), maxMs: e.max, samples: e.n }))
      .filter((p) => p.samples >= 2)
      .sort((a, b) => b.avgMs - a.avgMs)
      .slice(0, data.limit);
    return { pages };
  });

// ─── Admin: recent key actions ───────────────────────────────────────────────

export const listRecentActions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: any) =>
    z.object({ limit: z.number().int().min(1).max(200).default(50) }).parse(d || {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();
    const { data: rows, error } = await db
      .from("watcher_actions")
      .select("id, action, path, meta, created_at, visitor_id")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw new Error(error.message);
    return { actions: rows || [] };
  });

// ─── Admin: list all users (visitors with identity resolution) ─────────────
// Every visitor appears here — signed-in accounts AND anonymous sessions.
// Names resolve from (1) stored identity hints, (2) auth.users via service role,
// (3) "previously signed in as" via matching IP hash, (4) "Visitor #xxxx" fallback.
// Browsers never expose real names, so anonymous visitors without any account
// history are shown as Visitor #<short id>.

function browserVersion(ua: string): string {
  const u = ua || "";
  let m: RegExpMatchArray | null = null;
  if (/edg/i.test(u)) m = u.match(/edg\/([\d.]+)/i);
  else if (/opr\/|opera/i.test(u)) m = u.match(/(?:opr\/|opera\/)([\d.]+)/i);
  else if (/chrome|chromium|crios/i.test(u)) m = u.match(/(?:chrome|chromium|crios)\/([\d.]+)/i);
  else if (/firefox|fxios/i.test(u)) m = u.match(/(?:firefox|fxios)\/([\d.]+)/i);
  else if (/safari/i.test(u) && !/chrome/i.test(u)) m = u.match(/version\/([\d.]+)/i);
  return (m?.[1] || "").split(".").slice(0, 2).join(".");
}

const listUsersInput = z.object({
  limit: z.number().int().min(1).max(200).default(50),
  offset: z.number().int().min(0).default(0),
  search: z.string().max(100).optional().default(""),
  status: z.enum(["all", "active", "banned", "signed_in", "anonymous"]).default("all"),
});

export const listAllUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(listUsersInput)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();

    let q = db
      .from("visitor_sessions")
      .select(
        "id, ip_hash, ip_raw, ip_display, user_agent, browser, os, device, country, city, first_seen, last_seen, page_views, risk_score, user_id, display_name, user_email",
        { count: "exact" },
      )
      .order("last_seen", { ascending: false });

    const s = (data.search || "").trim().replace(/[%_,().]/g, "");
    if (s) {
      q = q.or(
        `ip_raw.ilike.%${s}%,ip_display.ilike.%${s}%,display_name.ilike.%${s}%,user_email.ilike.%${s}%,browser.ilike.%${s}%`,
      );
    }
    if (data.status === "signed_in") q = q.not("user_id", "is", null);
    if (data.status === "anonymous") q = q.is("user_id", null);

    const { data: rows, error, count } = await q.range(data.offset, data.offset + data.limit - 1);
    if (error) throw new Error(error.message);

    const { visitorBanFlags } = await import("./ban-enforcement.server");
    const flags = await visitorBanFlags(rows ?? []);
    const isBanned = (r: Parameters<typeof flags>[0]) => flags(r).banned;

    let filtered = rows || [];
    if (data.status === "banned") filtered = filtered.filter((r: any) => isBanned(r));
    if (data.status === "active") filtered = filtered.filter((r: any) => !isBanned(r));

    // Resolve display identities in parallel (bounded by page size).
    const users = await Promise.all(
      filtered.map(async (r: any) => {
        let name: string | null = r.display_name || null;
        let email: string | null = r.user_email || null;
        // Fall back to the auth record for signed-in users missing stored hints.
        if ((!name || !email) && r.user_id) {
          try {
            const { data: ud } = await db.auth.admin.getUserById(r.user_id);
            const u = (
              ud as unknown as {
                user?: { email?: string; user_metadata?: Record<string, unknown> };
              }
            )?.user;
            if (u) {
              email = email || u.email || null;
              const md = u.user_metadata || {};
              name =
                name ||
                (md.display_name as string) ||
                (md.full_name as string) ||
                (md.name as string) ||
                null;
            }
          } catch {
            /* ignore — fall through to fallbacks */
          }
        }
        // Anonymous session: did this IP ever sign in? (best-effort hint)
        let knownAs: string | null = null;
        if (!r.user_id && !name) {
          try {
            const { data: known } = await db
              .from("visitor_sessions")
              .select("display_name, user_email")
              .eq("ip_hash", r.ip_hash)
              .not("user_id", "is", null)
              .order("last_seen", { ascending: false })
              .limit(1)
              .maybeSingle();
            const k = known as unknown as { display_name?: string; user_email?: string } | null;
            if (k) knownAs = k.display_name || k.user_email || "a signed-in account";
          } catch {
            /* ignore */
          }
        }
        if (!name && email) name = email.split("@")[0];
        if (!name) name = `Visitor #${(r.ip_hash || "000000").slice(0, 6)}`;

        return {
          id: r.id,
          ipHash: r.ip_hash,
          ip: r.ip_raw || r.ip_display || "—",
          userAgent: r.user_agent || "",
          browser: r.browser || "—",
          browserVersion: browserVersion(r.user_agent || ""),
          os: r.os || "—",
          device: r.device || "—",
          country: r.country || null,
          city: r.city || null,
          firstSeen: r.first_seen,
          lastSeen: r.last_seen,
          pageViews: r.page_views || 0,
          riskScore: r.risk_score || 0,
          userId: r.user_id || null,
          name,
          email,
          knownAs,
          signedIn: !!r.user_id,
          ...flags(r),
        };
      }),
    );

    return { total: count || 0, users };
  });
