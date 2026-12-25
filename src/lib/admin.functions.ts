import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { assertAdmin } from "./admin.server";

export type AdminUserRow = {
  id: string;
  email: string;
  display_name: string | null;
  plan: string | null;
  created_at: string | null;
  last_active: string | null;
  status: "active" | "suspended" | "banned";
  suspended_until: string | null;
  reason: string | null;
  credits: number;
  flagged: boolean;
};

/** Am I an admin? Used to gate the /admin and /warp-master routes client-side. */
export const amIAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getStaffRole, atLeast } = await import("./staff.server");
    const role = await getStaffRole(context.supabase, context.userId).catch(() => null);
    const { hasValidGrant } = await import("./admin-session.server");
    return {
      isAdmin: atLeast(role, "moderator"),
      role,
      hasGrant: await hasValidGrant(context.userId),
      userId: context.userId,
    };
  });

/** Am I the Black Whole Master owner? (owner-only super tool) */
export const amIOwner = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.rpc("is_owner", { _user_id: context.userId });
    return { isOwner: !!data, email: (context.claims?.email as string | undefined) ?? null };
  });

export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { search?: string }) =>
    z.object({ search: z.string().max(200).optional() }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId, "moderator");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: authList } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    const users = authList?.users ?? [];

    const ids = users.map((u) => u.id);
    const [{ data: profiles }, { data: mods }, { data: credits }, { data: flags }] =
      await Promise.all([
        supabaseAdmin.from("profiles").select("id, display_name, plan").in("id", ids),
        supabaseAdmin
          .from("account_moderation")
          .select("user_id, status, suspended_until, reason")
          .in("user_id", ids),
        supabaseAdmin.from("credits").select("user_id, balance").in("user_id", ids),
        supabaseAdmin.from("fraud_flags").select("user_id").eq("status", "pending").in("user_id", ids),
      ]);

    const pMap = new Map((profiles ?? []).map((p) => [p.id, p]));
    const mMap = new Map((mods ?? []).map((m) => [m.user_id, m]));
    const cMap = new Map((credits ?? []).map((c) => [c.user_id, c.balance]));
    const flagged = new Set((flags ?? []).map((f) => f.user_id));

    let rows: AdminUserRow[] = users.map((u) => {
      const m = mMap.get(u.id);
      return {
        id: u.id,
        email: u.email ?? "(no email)",
        display_name: pMap.get(u.id)?.display_name ?? null,
        plan: pMap.get(u.id)?.plan ?? null,
        created_at: u.created_at ?? null,
        last_active: u.last_sign_in_at ?? null,
        status: (m?.status as AdminUserRow["status"]) ?? "active",
        suspended_until: m?.suspended_until ?? null,
        reason: m?.reason ?? null,
        credits: cMap.get(u.id) ?? 0,
        flagged: flagged.has(u.id),
      };
    });

    if (data.search) {
      const q = data.search.toLowerCase();
      rows = rows.filter(
        (r) => r.email.toLowerCase().includes(q) || (r.display_name ?? "").toLowerCase().includes(q),
      );
    }
    rows.sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    return rows;
  });

async function writeAudit(
  adminId: string,
  action: string,
  targetUserId: string | null,
  details: Record<string, unknown>,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin
    .from("admin_audit_log")
    .insert({ admin_id: adminId, action, target_user_id: targetUserId, details: details as never });
  if (error) console.error("[admin] audit write failed", error.message);
}

/** Admin-typed reasons go out as short plain text: no links, markup or control characters. */
function safeEmailReason(reason: string): string {
  return reason
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/(?:https?:\/\/|www\.)\S+/gi, "[link removed]")
    .replace(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|app|online|co|xyz|ru|info|me|ly)\b\S*/gi, "[link removed]")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 300);
}

export const suspendUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      userId: string;
      until: string;
      reason: string;
      autoUnsuspend: boolean;
      notify?: boolean;
    }) =>
      z
        .object({
          userId: z.string().uuid(),
          until: z.string(),
          reason: z.string().min(1).max(1000),
          autoUnsuspend: z.boolean(),
          notify: z.boolean().optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: suspendErr } = await supabaseAdmin.from("account_moderation").upsert(
      {
        user_id: data.userId,
        status: "suspended",
        suspended_until: data.until,
        reason: data.reason,
        auto_unsuspend: data.autoUnsuspend,
        updated_by: context.userId,
      },
      { onConflict: "user_id" },
    );
    if (suspendErr) throw new Error(`Suspend failed: ${suspendErr.message}`);
    await writeAudit(context.userId, "suspend", data.userId, {
      until: data.until,
      reason: data.reason,
      autoUnsuspend: data.autoUnsuspend,
    });

    if (data.notify) {
      try {
        const { data: u } = await supabaseAdmin.auth.admin.getUserById(data.userId);
        const to = u?.user?.email;
        if (to) {
          await sendModerationEmail(
            to,
            "Your account has been suspended",
            `Your account is suspended until ${new Date(data.until).toLocaleString()}.\n\nReason: ${safeEmailReason(data.reason)}\n\nContact support@blackwhole.online if you believe this is a mistake.`,
          );
        }
      } catch (e) {
        console.error("suspend notify failed", e);
      }
    }
    return { ok: true };
  });

export const banUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; reason?: string; alsoIpBan?: boolean }) =>
    z
      .object({
        userId: z.string().uuid(),
        reason: z.string().max(1000).optional(),
        alsoIpBan: z.boolean().optional().default(false),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId) throw new Error("You cannot ban your own account.");
    // Guardrail: staff accounts (owner/super_admin/admin/moderator) cannot
    // be banned — has_role('admin') alone missed owners without a role row.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: targetRole, error: roleErr } = await supabaseAdmin.rpc("staff_role", {
      _user_id: data.userId,
    });
    if (roleErr) throw new Error("Authorization check failed");
    if (targetRole) throw new Error("Cannot ban a staff account. Remove their staff role first.");

    const { data: u } = await supabaseAdmin.auth.admin.getUserById(data.userId);
    const { banAccountEverywhere } = await import("./ban-enforcement.server");
    const r = await banAccountEverywhere({
      adminId: context.userId,
      userId: data.userId,
      email: u?.user?.email ?? null,
      reason: data.reason ?? "Banned by admin",
      alsoIpBan: data.alsoIpBan,
    });
    // Archive all their projects (error surfaced, ban already stands).
    const { error: archErr } = await supabaseAdmin
      .from("projects")
      .update({ status: "archived" })
      .eq("user_id", data.userId);
    if (archErr) console.error("[admin] project archive on ban failed", archErr.message);
    return { ok: true, ipsBanned: r.ipsBanned, email: r.email };
  });

export const setUserStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; status: "active" }) =>
    z.object({ userId: z.string().uuid(), status: z.literal("active") }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId) {
      throw new Error("Another administrator must restore your account.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(data.userId);
    const { unbanAccountEverywhere } = await import("./ban-enforcement.server");
    const r = await unbanAccountEverywhere({
      adminId: context.userId,
      userId: data.userId,
      email: u?.user?.email ?? null,
    });
    return { ok: true, email: r.email };
  });

export const resetUserPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string }) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(data.userId);
    const email = u?.user?.email;
    if (!email) throw new Error("User has no email");
    await supabaseAdmin.auth.admin.generateLink({ type: "recovery", email });
    await writeAudit(context.userId, "reset_password", data.userId, { email });
    return { ok: true, email };
  });

export const adjustCredits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; delta: number; reason: string }) =>
    z
      .object({
        userId: z.string().uuid(),
        delta: z.number().int().min(-10000).max(10000),
        reason: z.string().min(1).max(200),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId) throw new Error("Self-grants are not allowed.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin
      .from("credits")
      .select("balance")
      .eq("user_id", data.userId)
      .maybeSingle();
    const balance = Math.max(0, (row?.balance ?? 0) + data.delta);
    await supabaseAdmin
      .from("credits")
      .upsert({ user_id: data.userId, balance }, { onConflict: "user_id" });
    await supabaseAdmin.from("credit_ledger").insert({
      user_id: data.userId,
      delta: data.delta,
      reason: `[admin] ${data.reason}`,
    });
    await writeAudit(context.userId, "adjust_credits", data.userId, {
      delta: data.delta,
      reason: data.reason,
      newBalance: balance,
    });
    return { ok: true, balance };
  });

export const listActivity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId?: string; actionType?: string; limit?: number }) =>
    z
      .object({
        userId: z.string().uuid().optional(),
        actionType: z.string().max(60).optional(),
        limit: z.number().int().min(1).max(500).optional(),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId, "moderator");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin
      .from("activity_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(data.limit ?? 200);
    if (data.userId) q = q.eq("user_id", data.userId);
    if (data.actionType) q = q.eq("action_type", data.actionType);
    const { data: rows } = await q;
    return rows ?? [];
  });

export const listAudit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId, "moderator");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows } = await supabaseAdmin
      .from("admin_audit_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(300);
    return rows ?? [];
  });

export const listFraudFlags = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId, "moderator");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows } = await supabaseAdmin
      .from("fraud_flags")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    return rows ?? [];
  });

export const reviewFraudFlag = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { flagId: string; verdict: "legitimate" | "banned" }) =>
    z.object({ flagId: z.string().uuid(), verdict: z.enum(["legitimate", "banned"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Atomically claim a pending review. Replays or already decided flags cannot trigger side effects.
    const { data: flag, error: reviewErr } = await supabaseAdmin
      .from("fraud_flags")
      .update({ status: data.verdict, reviewed_by: context.userId, reviewed_at: new Date().toISOString() })
      .eq("id", data.flagId)
      .eq("status", "pending")
      .select("user_id")
      .maybeSingle();
    if (reviewErr || !flag) throw new Error("Fraud flag is unavailable or already reviewed.");
    if (data.verdict === "banned" && flag?.user_id) {
      await supabaseAdmin.from("account_moderation").upsert(
        { user_id: flag.user_id, status: "banned", reason: "Fraud review", updated_by: context.userId },
        { onConflict: "user_id" },
      );
      await supabaseAdmin.from("projects").update({ status: "archived" }).eq("user_id", flag.user_id);
    }
    await writeAudit(context.userId, `fraud_${data.verdict}`, flag?.user_id ?? null, {
      flagId: data.flagId,
    });
    return { ok: true };
  });

/**
 * Fraud scan — real detection over real tables. Each rule queries actual rows;
 * with no matching data it simply finds nothing (never fabricates a flag).
 */
export const runFraudScan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = Date.now();
    const hourAgo = new Date(now - 3600_000).toISOString();
    const tenMinAgo = new Date(now - 600_000).toISOString();
    const fiveMinAgo = new Date(now - 300_000).toISOString();
    const dayAgo = new Date(now - 86_400_000).toISOString();
    const thirtyMinAgo = new Date(now - 1_800_000).toISOString();

    const candidates: { user_id: string; rule: string; severity: string; details: Record<string, unknown> }[] = [];

    // Rule 1: >50 messages in 1 hour.
    const { data: msgs } = await supabaseAdmin
      .from("agent_messages")
      .select("user_id")
      .gte("created_at", hourAgo);
    tally(msgs, 50, "high_message_rate", "high", "messages in 1h", candidates);

    // Rule 2: >5 apps in 10 minutes.
    const { data: sites } = await supabaseAdmin
      .from("agent_generated_sites")
      .select("user_id")
      .gte("created_at", tenMinAgo);
    tally(sites, 5, "app_gen_spike", "high", "apps in 10m", candidates);

    // Rule 3: 10+ failed logins in 5 minutes (needs login logging).
    const { data: fails } = await supabaseAdmin
      .from("activity_log")
      .select("user_id")
      .eq("action_type", "login_failed")
      .gte("created_at", fiveMinAgo);
    tally(fails, 10, "brute_force", "critical", "failed logins in 5m", candidates);

    // Rule 4: activity from multiple countries in <30 minutes (impossible travel).
    const { data: recent } = await supabaseAdmin
      .from("activity_log")
      .select("user_id, country")
      .gte("created_at", thirtyMinAgo)
      .not("country", "is", null);
    const countries = new Map<string, Set<string>>();
    (recent ?? []).forEach((r) => {
      if (!r.user_id || !r.country) return;
      if (!countries.has(r.user_id)) countries.set(r.user_id, new Set());
      countries.get(r.user_id)!.add(r.country);
    });
    countries.forEach((set, uid) => {
      if (set.size >= 2)
        candidates.push({
          user_id: uid,
          rule: "impossible_travel",
          severity: "critical",
          details: { countries: [...set] },
        });
    });

    // Rule 5: >10 distinct IPs in a day (credential stuffing proxy).
    const { data: ips } = await supabaseAdmin
      .from("activity_log")
      .select("user_id, ip")
      .gte("created_at", dayAgo)
      .not("ip", "is", null);
    const ipMap = new Map<string, Set<string>>();
    (ips ?? []).forEach((r) => {
      if (!r.user_id || !r.ip) return;
      if (!ipMap.has(r.user_id)) ipMap.set(r.user_id, new Set());
      ipMap.get(r.user_id)!.add(r.ip);
    });
    ipMap.forEach((set, uid) => {
      if (set.size > 10)
        candidates.push({ user_id: uid, rule: "many_ips", severity: "medium", details: { ips: set.size } });
    });

    // Insert only rules not already pending for that user.
    // Batched: one query for all existing pending flags, one batch insert
    // (was 2 sequential queries per candidate).
    const candidateUserIds = [...new Set(candidates.map((c) => c.user_id))];
    const { data: existingFlags } = await supabaseAdmin
      .from("fraud_flags")
      .select("user_id, rule")
      .eq("status", "pending")
      .in("user_id", candidateUserIds);
    const seenKeys = new Set(
      ((existingFlags ?? []) as { user_id: string; rule: string }[]).map(
        (f) => `${f.user_id}:${f.rule}`,
      ),
    );
    const fresh = candidates.filter((c) => {
      const key = `${c.user_id}:${c.rule}`;
      if (seenKeys.has(key)) return false;
      seenKeys.add(key); // dedupe within this batch too
      return true;
    });
    let created = 0;
    if (fresh.length > 0) {
      const { error: insErr } = await supabaseAdmin.from("fraud_flags").insert(fresh as never);
      if (!insErr) created = fresh.length;
    }
    await writeAudit(context.userId, "fraud_scan", null, { created, scanned: candidates.length });
    return { ok: true, created, flagged: candidates.length };
  });

function tally(
  rows: { user_id: string | null }[] | null,
  threshold: number,
  rule: string,
  severity: string,
  unit: string,
  out: { user_id: string; rule: string; severity: string; details: Record<string, unknown> }[],
) {
  const counts = new Map<string, number>();
  (rows ?? []).forEach((r) => {
    if (!r.user_id) return;
    counts.set(r.user_id, (counts.get(r.user_id) ?? 0) + 1);
  });
  counts.forEach((count, uid) => {
    if (count > threshold) out.push({ user_id: uid, rule, severity, details: { count, unit } });
  });
}

/** Send a moderation email via the Resend connector gateway (best-effort). */
async function sendModerationEmail(to: string, subject: string, text: string) {
  const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!LOVABLE_API_KEY || !RESEND_API_KEY) {
    console.warn("Email skipped: Resend connector not linked.");
    return;
  }
  await fetch("https://connector-gateway.lovable.dev/resend/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "X-Connection-Api-Key": RESEND_API_KEY,
    },
    body: JSON.stringify({
      from: "Black Whole <updates@mail.blackwhole.online>",
      to: [to],
      subject,
      text,
    }),
  });
}

/** Move a user between the Free and Pro plans, refreshing their allowance. */
export const setUserPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; plan: "free" | "pro" }) =>
    z.object({ userId: z.string().uuid(), plan: z.enum(["free", "pro"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId) throw new Error("Self-grants are not allowed.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ plan: data.plan })
      .eq("id", data.userId);
    if (error) throw new Error(error.message);

    // Mirror the plan into subscriptions so every plan check (Game Builder
    // gate, premium status, published-site badge) sees it consistently.
    const { error: subErr } = await supabaseAdmin
      .from("subscriptions")
      .upsert(
        {
          user_id: data.userId,
          plan: data.plan === "pro" ? "pro" : "free",
          status: data.plan === "pro" ? "active" : "canceled",
        },
        { onConflict: "user_id" },
      );
    if (subErr) throw new Error(subErr.message);

    // Pro accounts get their monthly allowance immediately so the change is
    // visible right away rather than at the next month rollover.
    if (data.plan === "pro") {
      const { data: row } = await supabaseAdmin
        .from("credits")
        .select("balance")
        .eq("user_id", data.userId)
        .maybeSingle();
      const balance = Math.max(row?.balance ?? 0, 2000);
      if (balance !== (row?.balance ?? 0)) {
        await supabaseAdmin
          .from("credits")
          .upsert({ user_id: data.userId, balance }, { onConflict: "user_id" });
        await supabaseAdmin.from("credit_ledger").insert({
          user_id: data.userId,
          delta: balance - (row?.balance ?? 0),
          reason: "[admin] Pro plan allowance",
        });
      }
    }

    await writeAudit(context.userId, "set_plan", data.userId, { plan: data.plan });
    return { ok: true, plan: data.plan };
  });

// ─── Email everyone ──────────────────────────────────────────────────────────
// A festival blast goes out from the site's own sender through the Resend
// connector. Owner-only, quiet on failures per recipient, and it reports the
// real counts so nobody has to guess what happened.

/** The Diwali email — one table-based layout that survives every mail client. */
export function diwaliEmailHtml(opts: {
  name?: string | null;
  videoUrl?: string | null;
  siteUrl?: string | null;
}) {
  const video = opts.videoUrl?.trim() || "https://blackwhole.online";
  const site = opts.siteUrl?.trim() || "https://blackwhole.online";
  // The name comes from sign-up, so it is escaped before it enters the HTML.
  const safeName = (opts.name ?? "")
    .slice(0, 60)
    .replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
    .trim();
  const hello = safeName ? `Happy Diwali, ${safeName}!` : "Happy Diwali!";
  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#0b0b10;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0b10;padding:28px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#141019;border-radius:20px;overflow:hidden;border:1px solid rgba(246,196,69,0.28);font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <tr><td style="padding:34px 32px 10px;text-align:center;">
    <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#f6c445;font-weight:700;">Black Whole</div>
    <h1 style="margin:14px 0 8px;font-size:29px;line-height:1.25;color:#fff;font-weight:800;">${hello}</h1>
    <p style="margin:0;font-size:15px;line-height:1.6;color:rgba(255,255,255,0.72);">
      May this festival of lights fill your home with warmth, your work with momentum,
      and your ideas with the glow they deserve.
    </p>
  </td></tr>

  <tr><td style="padding:22px 32px 6px;">
    <a href="${video}" style="display:block;text-decoration:none;border-radius:16px;overflow:hidden;background:linear-gradient(135deg,#3a1d12 0%,#7a3d12 45%,#f0a63c 100%);">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding:34px 20px;text-align:center;">
          <div style="width:58px;height:58px;border-radius:50%;background:rgba(255,255,255,0.94);margin:0 auto;line-height:58px;font-size:22px;color:#0b0b10;">&#9654;</div>
          <div style="margin-top:14px;font-size:13px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#fff;">Watch our Diwali wish</div>
          <div style="margin-top:4px;font-size:12px;color:rgba(255,255,255,0.82);">A 30-second greeting from the team</div>
        </td></tr>
      </table>
    </a>
  </td></tr>

  <tr><td style="padding:18px 32px 4px;">
    <p style="margin:0;font-size:14px;line-height:1.65;color:rgba(255,255,255,0.68);">
      Thank you for building with us. This Diwali, we are shipping a few gifts:
      more reasoning depth on Pro and Ultra, faster builds, and a cleaner workspace.
      Go light something up.
    </p>
  </td></tr>

  <tr><td align="center" style="padding:24px 32px 8px;">
    <a href="${site}" style="display:inline-block;background:#f6c445;color:#1a1206;text-decoration:none;font-weight:800;font-size:14px;padding:13px 26px;border-radius:999px;">Start building &rarr;</a>
  </td></tr>

  <tr><td style="padding:24px 32px 30px;text-align:center;">
    <p style="margin:0;font-size:12px;line-height:1.6;color:rgba(255,255,255,0.38);">
      Black Whole &middot; <a href="${site}" style="color:rgba(255,255,255,0.5);text-decoration:none;">blackwhole.online</a><br />
      You are receiving this because you have a Black Whole account.
    </p>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}

/** How many people would receive a blast (owner-only, no sending). */
export const countEmailRecipients = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isOwner } = await context.supabase.rpc("is_owner", {
      _user_id: context.userId,
    });
    if (!isOwner) throw new Error("Owner only");
    const { requireStaff } = await import("./staff.server");
    await requireStaff(context.supabase, context.userId, "owner");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const emails = new Set<string>();
    for (let page = 1; page <= 10; page += 1) {
      const { data } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
      const users = data?.users ?? [];
      users.forEach((u) => {
        if (u.email && u.email_confirmed_at) emails.add(u.email.toLowerCase());
      });
      if (users.length < 1000) break;
    }
    return { recipients: emails.size };
  });

/**
 * Send the festival email to every confirmed account. Owner-only.
 * Batched, best-effort per address: one bad mailbox never stops the blast.
 */
export const sendEmailBlast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { videoUrl?: string | null; dryRun?: boolean }) =>
    z
      .object({
        // Only https links on our own site or YouTube may go to every account.
        videoUrl: z
          .string()
          .max(500)
          .url()
          .refine((v) => {
            try {
              const u = new URL(v);
              return (
                u.protocol === "https:" &&
                /^(?:(?:www|app)\.)?blackwhole\.online$|^(?:www\.)?youtube\.com$|^youtu\.be$/.test(u.hostname)
              );
            } catch {
              return false;
            }
          }, "Video link must be on blackwhole.online or YouTube.")
          .optional()
          .nullable(),
        dryRun: z.boolean().optional(),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { data: isOwner } = await context.supabase.rpc("is_owner", {
      _user_id: context.userId,
    });
    if (!isOwner) throw new Error("Owner only");
    // Mass email also needs a live admin-portal sign-in, not just a session token.
    const { requireStaff } = await import("./staff.server");
    await requireStaff(context.supabase, context.userId, "owner");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const emails = new Set<string>();
    const names = new Map<string, string>();
    for (let page = 1; page <= 10; page += 1) {
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
      const users = list?.users ?? [];
      users.forEach((u) => {
        if (u.email && u.email_confirmed_at) {
          const email = u.email.toLowerCase();
          emails.add(email);
          const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
          const name =
            (typeof meta.full_name === "string" && meta.full_name) ||
            (typeof meta.name === "string" && meta.name) ||
            "";
          if (name) names.set(email, name.split(" ")[0]);
        }
      });
      if (users.length < 1000) break;
    }
    const recipients = [...emails];
    if (data.dryRun) return { recipients: recipients.length, sent: 0, failed: 0 };

    const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
    const RESEND_API_KEY = process.env.RESEND_API_KEY;
    if (!LOVABLE_API_KEY || !RESEND_API_KEY) {
      throw new Error("The Resend connector is not linked, so no email can be sent.");
    }

    const subject = "Happy Diwali from Black Whole";
    let sent = 0;
    let failed = 0;
    for (let i = 0; i < recipients.length; i += 10) {
      const batch = recipients.slice(i, i + 10);
      await Promise.all(
        batch.map(async (to) => {
          try {
            const res = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${LOVABLE_API_KEY}`,
                "X-Connection-Api-Key": RESEND_API_KEY,
              },
              body: JSON.stringify({
                from: "Black Whole <updates@mail.blackwhole.online>",
                to: [to],
                subject,
                html: diwaliEmailHtml({
                  name: names.get(to) ?? null,
                  videoUrl: data.videoUrl ?? null,
                }),
              }),
            });
            if (res.ok) sent += 1;
            else failed += 1;
          } catch {
            failed += 1;
          }
        }),
      );
      await new Promise((r) => setTimeout(r, 250));
    }

    await writeAudit(context.userId, "email_blast", null, { subject, sent, failed });
    return { recipients: recipients.length, sent, failed };
  });
