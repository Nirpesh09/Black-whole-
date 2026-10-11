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
        })
        .eq("id", sessionId);
    } else {
      const { data: created, error } = await db
        .from("visitor_sessions")
        .insert({
          ip_hash: ipHash,
          ip_display: maskIp(ip),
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

    // Ban check (also done separately, but piggyback here to save a round-trip).
    const { data: ban } = await db
      .from("watcher_bans")
      .select("reason, expires_at")
      .eq("ip_hash", ipHash)
      .maybeSingle();

    let banned = false;
    let banReason: string | null = null;
    if (ban && (!ban.expires_at || new Date(ban.expires_at) > new Date())) {
      banned = true;
      banReason = ban.reason;
    }

    return { sessionId, banned, banReason };
  });

// ─── Public: check ban status ───────────────────────────────────────────────

export const checkBanStatus = createServerFn({ method: "GET" }).handler(async () => {
  const req = getRequest();
  const ipHash = hashIp(getClientIp(req));
  const db = watcherDb();
  const { data: ban } = await db
    .from("watcher_bans")
    .select("reason, expires_at, banned_by")
    .eq("ip_hash", ipHash)
    .maybeSingle();
  if (ban && (!ban.expires_at || new Date(ban.expires_at) > new Date())) {
    return { banned: true, reason: ban.reason, expiresAt: ban.expires_at };
  }
  return { banned: false, reason: null, expiresAt: null };
});

// ─── Public: report an error ────────────────────────────────────────────────

const errorInput = z.object({
  errorType: z.enum(["js_error", "api_error", "crash", "preview_fail", "auth_error", "other"]),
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

    // Alert the owner for crashes and preview failures (de-duplicated: only if
    // no admin notification went out for the same error type in the last hour).
    const critical = data.errorType === "crash" || data.errorType === "preview_fail";
    if (critical) {
      const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { count } = await db
        .from("watcher_errors")
        .select("id", { count: "exact", head: true })
        .eq("error_type", data.errorType)
        .eq("notified_admin", true)
        .gte("created_at", hourAgo);
      if (!count) {
        const page = clip(data.url, 200) || "unknown page";
        await sendWatcherAlert(
          `🚨 Watcher: ${data.errorType} on Black Whole`,
          `<p><strong>Type:</strong> ${data.errorType}</p>
           <p><strong>Page:</strong> ${page}</p>
           <p><strong>Message:</strong> ${message.slice(0, 300)}</p>
           ${autoFix ? `<p><strong>Auto-fix:</strong> ${autoFix}</p>` : ""}`,
        );
        await db.from("watcher_errors").update({ notified_admin: true }).eq("id", row.id);
      }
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
    const { data: rows, error, count } = await db
      .from("visitor_sessions")
      .select("id, ip_display, browser, os, device, country, city, first_seen, last_seen, page_views, risk_score, user_id", { count: "exact" })
      .order("last_seen", { ascending: false })
      .range(data.offset, data.offset + data.limit - 1);
    if (error) throw new Error(error.message);

    // Attach ban status per visitor.
    const { data: bans } = await db.from("watcher_bans").select("ip_hash");
    const bannedHashes = new Set((bans || []).map((b: { ip_hash: string }) => b.ip_hash));

    // We only store ip_hash server-side; fetch hashes for ban matching.
    const { data: withHashes } = await db
      .from("visitor_sessions")
      .select("id, ip_hash")
      .in("id", (rows || []).map((r: { id: string }) => r.id));

    const hashById = new Map((withHashes || []).map((r: { id: string; ip_hash: string }) => [r.id, r.ip_hash]));

    return {
      total: count || 0,
      visitors: (rows || []).map((r: Record<string, unknown>) => ({
        ...r,
        ipHash: hashById.get(r.id as string) || null,
        banned: bannedHashes.has(hashById.get(r.id as string) || ""),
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
});

export const banVisitor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => banInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();

    // Look up the masked IP display for this hash.
    const { data: session } = await db
      .from("visitor_sessions")
      .select("ip_display")
      .eq("ip_hash", data.ipHash)
      .order("last_seen", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { error } = await db.from("watcher_bans").upsert(
      {
        ip_hash: data.ipHash,
        ip_display: session?.ip_display || null,
        reason: data.reason,
        banned_by: "admin",
        banned_by_user_id: context.userId,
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
      `<p><strong>IP:</strong> ${session?.ip_display || data.ipHash.slice(0, 12) + "…"}</p>
       <p><strong>Reason:</strong> ${data.reason}</p>
       <p><strong>Expires:</strong> ${data.expiresAt || "permanent"}</p>`,
    );

    return { ok: true };
  });

export const unbanVisitor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ipHash: z.string().min(10).max(128) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const db = watcherDb();
    const { error } = await db.from("watcher_bans").delete().eq("ip_hash", data.ipHash);
    if (error) throw new Error(error.message);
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
          `<p><strong>IP:</strong> ${visitor.ip_display || "unknown"}</p>
           <p><strong>Risk score:</strong> ${score}/100</p>
           <p><strong>Signals:</strong> ${signals.join("; ")}</p>`,
        );
      }
    }

    return { riskScore: score, signals, autoBanned };
  });
