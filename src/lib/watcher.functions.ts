// Watcher server functions: visitor tracking, error reporting, ban management.
// Public functions (track/report/check) need NO sign-in — every visitor is tracked.
// Admin functions require the admin role (assertAdmin).

import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { assertAdmin } from "./admin.server";
import {
  watcherDb,
  hashIp,
  maskIp,
  getClientIp,
  parseUserAgent,
  sendWatcherAlert,
  sendBanEmail,
} from "./watcher.server";

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

// ─── Public: track visitor (no auth required) ───────────────────────────────

const trackInput = z.object({
  userAgent: z.string().max(500).optional().default(""),
  url: z.string().max(500).optional().default(""),
  userId: z.string().uuid().optional(),
});

export const trackVisitor = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => trackInput.parse(d))
  .handler(async ({ data }) => {
    sweepRateLimitBuckets();
    // Rate-limit by nothing yet (no IP until we read it) — use a loose global bucket.
    const req = getRequest();
    const ip = getClientIp(req);
    const verdict = checkRateLimit(req, { limit: 60, windowMs: 60_000, scope: "watcher-track" });
    if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

    const db = watcherDb();
    const ipHash = hashIp(ip);
    const ua = clip(data.userAgent, 500) || req.headers.get("user-agent") || "";
    const parsed = parseUserAgent(ua);

    // Upsert: find today's session for this IP hash, else create.
    const { data: existing } = await db
      .from("visitor_sessions")
      .select("id, page_views")
      .eq("ip_hash", ipHash)
      .order("last_seen", { ascending: false })
      .limit(1)
      .maybeSingle();

    let sessionId: string;
    if (existing) {
      sessionId = existing.id;
      await db
        .from("visitor_sessions")
        .update({
          last_seen: new Date().toISOString(),
          page_views: (existing.page_views || 1) + 1,
          user_agent: ua || undefined,
          user_id: data.userId || undefined,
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
          user_id: data.userId || null,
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
    if (data.userId) {
      const { data: ab } = await db
        .from("watcher_bans")
        .select("reason, expires_at")
        .eq("user_id", data.userId)
        .maybeSingle();
      accountBan = ab;
    }

    const isActive = (b: { expires_at: string | null } | null) =>
      !!b && (!b.expires_at || new Date(b.expires_at) > new Date());
    const activeBan = isActive(ipBan) ? ipBan : isActive(accountBan) ? accountBan : null;

    return { sessionId, banned: !!activeBan, banReason: activeBan?.reason || null };
  });

// ─── Public: check ban status ───────────────────────────────────────────────

const banCheckInput = z.object({
  userId: z.string().uuid().optional(),
});

export const checkBanStatus = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => banCheckInput.parse(d || {}))
  .handler(async ({ data }) => {
    const req = getRequest();
    const ipHash = hashIp(getClientIp(req));
    const db = watcherDb();
    const { data: ipBan } = await db
      .from("watcher_bans")
      .select("reason, expires_at, banned_by")
      .eq("ip_hash", ipHash)
      .maybeSingle();

    let accountBan: { reason: string; expires_at: string | null; banned_by: string } | null = null;
    if (data.userId) {
      const { data: ab } = await db
        .from("watcher_bans")
        .select("reason, expires_at, banned_by")
        .eq("user_id", data.userId)
        .maybeSingle();
      accountBan = ab;
    }

    const isActive = (b: { expires_at: string | null } | null) =>
      !!b && (!b.expires_at || new Date(b.expires_at) > new Date());
    const active = isActive(ipBan) ? ipBan : isActive(accountBan) ? accountBan : null;
    if (active) {
      return { banned: true, reason: active.reason, expiresAt: active.expires_at };
    }
    return { banned: false, reason: null, expiresAt: null };
  });

// ─── Public: report an error ────────────────────────────────────────────────

const errorInput = z.object({
  errorType: z.enum(["js_error", "api_error", "crash", "preview_fail", "auth_error", "agent_stall", "agent_failure", "other"]),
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
  .inputValidator((d: unknown) => errorInput.parse(d))
  .handler(async ({ data }) => {
    const req = getRequest();
    sweepRateLimitBuckets();
    const verdict = checkRateLimit(req, { limit: 20, windowMs: 60_000, scope: "watcher-error" });
    if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

    const message = clip(data.message, 1000);
    if (ERROR_NOISE.some((re) => re.test(message))) return { logged: false, reason: "noise" };

    const db = watcherDb();
    const autoFix = attemptAutoFix(data.errorType, message);

    const { data: row, error } = await db
      .from("watcher_errors")
      .insert({
        visitor_id: data.sessionId || null,
        error_type: data.errorType,
        message,
        stack: clip(data.stack, 4000) || null,
        url: clip(data.url, 500) || null,
        auto_fix_attempted: !!autoFix,
        auto_fix_result: autoFix,
        notified_admin: false,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    // Queue for the AI agent: every error gets investigated/fixed without
    // waiting for Nirpesh. Status starts as 'pending'.
    try {
      await db.from("watcher_agent_queue").insert({
        error_id: row.id,
        error_summary: `[${data.errorType}] ${message.slice(0, 300)}`,
        url: clip(data.url, 500) || null,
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
      .select("message")
      .eq("error_type", data.errorType)
      .eq("notified_admin", true)
      .gte("created_at", hourAgo)
      .limit(25);
    const alreadySent = (recentNotified || []).some(
      (r: { message: string }) => `${data.errorType}:${(r.message || "").slice(0, 200)}` === signature,
    );
    if (!alreadySent) {
      const page = clip(data.url, 200) || "unknown page";
      await sendWatcherAlert(
        `👁️ Watcher: ${data.errorType} on Black Whole`,
        `<p><strong>Type:</strong> ${data.errorType}</p>
         <p><strong>Page:</strong> ${page}</p>
         <p><strong>Message:</strong> ${message.slice(0, 300)}</p>
         ${autoFix ? `<p><strong>Auto-fix:</strong> ${autoFix}</p>` : ""}
         <p style="color:#888;font-size:12px;">Queued for AI agent investigation.</p>`,
      );
      await db.from("watcher_errors").update({ notified_admin: true }).eq("id", row.id);
    }

    return { logged: true, autoFix };
  });

// ─── Admin: list visitors ───────────────────────────────────────────────────

export const listVisitors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { limit?: number; offset?: number }) =>
    z.object({ limit: z.number().int().min(1).max(200).default(50), offset: z.number().int().min(0).default(0) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();
    // Admin sees FULL details: raw IP, full user agent, account linkage.
    const { data: rows, error, count } = await db
      .from("visitor_sessions")
      .select(
        "id, ip_hash, ip_raw, ip_display, user_agent, browser, os, device, country, city, first_seen, last_seen, page_views, risk_score, user_id",
        { count: "exact" },
      )
      .order("last_seen", { ascending: false })
      .range(data.offset, data.offset + data.limit - 1);
    if (error) throw new Error(error.message);

    // Attach ban status per visitor (by IP hash or by account).
    const { data: bans } = await db.from("watcher_bans").select("ip_hash, user_id");
    const bannedHashes = new Set((bans || []).map((b: { ip_hash: string }) => b.ip_hash));
    const bannedUserIds = new Set(
      (bans || []).map((b: { user_id: string | null }) => b.user_id).filter(Boolean),
    );

    return {
      total: count || 0,
      visitors: (rows || []).map((r: Record<string, unknown>) => ({
        ...r,
        // Full IP for admin (falls back to masked display for old rows).
        ip: (r.ip_raw as string) || (r.ip_display as string) || "—",
        signedIn: !!r.user_id,
        banned:
          bannedHashes.has((r.ip_hash as string) || "") ||
          (r.user_id ? bannedUserIds.has(r.user_id as string) : false),
      })),
    };
  });

// ─── Admin: list errors ─────────────────────────────────────────────────────

export const listWatcherErrors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { limit?: number }) =>
    z.object({ limit: z.number().int().min(1).max(200).default(50) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();
    const { data: rows, error } = await db
      .from("watcher_errors")
      .select("id, error_type, message, url, auto_fix_attempted, auto_fix_result, notified_admin, created_at")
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
  .inputValidator((d: unknown) => banInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();

    // Look up the visitor for display info.
    const { data: session } = await db
      .from("visitor_sessions")
      .select("ip_display, ip_raw, user_id")
      .eq("ip_hash", data.ipHash)
      .order("last_seen", { ascending: false })
      .limit(1)
      .maybeSingle();

    const targetUserId = data.banAccount ? data.userId || session?.user_id || null : null;

    const { error } = await db.from("watcher_bans").upsert(
      {
        ip_hash: data.ipHash,
        ip_display: session?.ip_display || null,
        reason: data.reason,
        banned_by: "admin",
        banned_by_user_id: context.userId,
        user_id: targetUserId,
        user_email: data.userEmail || null,
        expires_at: data.expiresAt || null,
      },
      { onConflict: "ip_hash" },
    );
    if (error) throw new Error(error.message);

    // Email the user if we know their address.
    if (data.userEmail) {
      await sendBanEmail(data.userEmail, data.reason, data.expiresAt || null);
    }

    await sendWatcherAlert(
      `🔨 Watcher: visitor banned by admin`,
      `<p><strong>IP:</strong> ${session?.ip_raw || session?.ip_display || data.ipHash.slice(0, 12) + "…"}</p>
       ${targetUserId ? `<p><strong>Account:</strong> also banned (user_id)</p>` : ""}
       <p><strong>Reason:</strong> ${data.reason}</p>
       <p><strong>Expires:</strong> ${data.expiresAt || "permanent"}</p>`,
    );

    return { ok: true, bannedAccount: !!targetUserId };
  });

export const unbanVisitor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ ipHash: z.string().min(10).max(128), userId: z.string().uuid().optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();
    const { error } = await db.from("watcher_bans").delete().eq("ip_hash", data.ipHash);
    if (error) throw new Error(error.message);
    // Also clear any account-level ban for this user.
    if (data.userId) {
      await db.from("watcher_bans").delete().eq("user_id", data.userId);
    }
    return { ok: true };
  });

// ─── Admin: AI activity analysis + auto-ban ─────────────────────────────────

const SUSPICIOUS_UA = [/sqlmap/i, /nikto/i, /nmap/i, /masscan/i, /hydra/i, /burp/i, /acunetix/i, /nessus/i, /zgrab/i, /censys/i];

export const analyzeVisitor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ visitorId: z.string().uuid() }).parse(d))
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
    if (viewsPerMin > 60) { score += 40; signals.push(`Extreme request rate: ${viewsPerMin.toFixed(0)}/min`); }
    else if (viewsPerMin > 20) { score += 20; signals.push(`High request rate: ${viewsPerMin.toFixed(0)}/min`); }

    // 2. Error spam in the last 10 minutes.
    const tenMinAgo = new Date(now - 10 * 60 * 1000).toISOString();
    const { count: errCount } = await db
      .from("watcher_errors")
      .select("id", { count: "exact", head: true })
      .eq("visitor_id", visitor.id)
      .gte("created_at", tenMinAgo);
    if ((errCount || 0) > 20) { score += 30; signals.push(`Error spam: ${errCount} errors in 10 min`); }
    else if ((errCount || 0) > 5) { score += 10; signals.push(`${errCount} errors in 10 min`); }

    // 3. Known attack tooling in user agent.
    const ua: string = visitor.user_agent || "";
    if (SUSPICIOUS_UA.some((re) => re.test(ua))) { score += 40; signals.push("Attack-tool user agent detected"); }

    // 4. Missing/empty user agent (often bots).
    if (!ua || ua.length < 10) { score += 15; signals.push("Missing user agent"); }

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
          `<p><strong>IP:</strong> ${visitor.ip_raw || visitor.ip_display || "unknown"}</p>
           <p><strong>Risk score:</strong> ${score}/100</p>
           <p><strong>Signals:</strong> ${signals.join("; ")}</p>`,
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
