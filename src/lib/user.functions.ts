import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

// Usage-based model: generous monthly allowance instead of tiny daily cap.
const STARTUP_CREDITS = 500;  // ~100 builds worth; resets monthly
const MONTHLY_TOPUP = 500;    // monthly allowance (no daily drip)
export const REFERRAL_BONUS = 50;

/** Monthly allowance per plan. Paid plans get the credits their plan includes. */
export const PLAN_ALLOWANCE: Record<string, number> = {
  free: 500,
  pro: 2000,
  premium: 3500,
};

export function allowanceForPlan(plan?: string | null): number {
  return PLAN_ALLOWANCE[plan ?? "free"] ?? MONTHLY_TOPUP;
}

function thisMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function genReferralCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 7; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

/**
 * Real credit reconciliation. Creates the row for a brand-new account and
 * applies the monthly allowance whenever the stored period is behind the
 * current month. Called from BOTH onboarding and every `getMe`, so the
 * balance a user sees is always the true, up-to-date balance instead of a
 * stale number left over from the month they signed up.
 */
async function reconcileCredits(
  userId: string,
  plan?: string | null,
): Promise<{ balance: number; period: string; allowance: number }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const period = thisMonth();
  // credits.last_daily_claim is a DATE column: Postgres rejects the bare
  // "YYYY-MM" month string with `invalid input syntax for type date`, which
  // silently swallowed every welcome-grant insert (audit finding: balances
  // showed 0 despite ledger entries). Always write the first of the month.
  const periodDate = `${period}-01`;
  const allowance = allowanceForPlan(plan);

  let row: { balance: number | null; last_daily_claim: string | null } | null;
  {
    const { data } = await supabaseAdmin
      .from("credits")
      .select("balance, last_daily_claim")
      .eq("user_id", userId)
      .maybeSingle();
    row = (data as { balance: number | null; last_daily_claim: string | null } | null) ?? null;
  }

  if (!row) {
    // Race-proof welcome grant: signup fires several concurrent setup calls,
    // and a naive check-then-insert let every one of them insert a row (the
    // audit caught 4x welcome bonuses). ON CONFLICT DO NOTHING means only ONE
    // call actually creates the row — the others see zero returned rows and
    // skip the ledger entry entirely.
    const { data: created } = await supabaseAdmin
      .from("credits")
      .upsert(
        { user_id: userId, balance: STARTUP_CREDITS, last_daily_claim: periodDate },
        { onConflict: "user_id", ignoreDuplicates: true },
      )
      .select();
    if (created && created.length > 0) {
      await supabaseAdmin.from("credit_ledger").insert({
        user_id: userId,
        delta: STARTUP_CREDITS,
        reason: `Welcome allowance (${STARTUP_CREDITS} credits)`,
      });
      return { balance: STARTUP_CREDITS, period, allowance };
    }
    // Another concurrent call created the row first — re-read it so the
    // code below operates on the row that actually exists.
    if (!row) {
      const { data: reread } = await supabaseAdmin
        .from("credits")
        .select("balance, last_daily_claim")
        .eq("user_id", userId)
        .maybeSingle();
      row = reread as { balance: number | null; last_daily_claim: string | null } | null;
    }
    if (!row) {
      // Should be unreachable now, but never crash signup over a credit read.
      return { balance: 0, period, allowance };
    }
  }

  if ((row.last_daily_claim ?? "").slice(0, 7) === period) {
    return { balance: row.balance ?? 0, period, allowance };
  }

  // New month: the allowance refreshes to at least the plan's allowance so
  // unused credits never inflate the balance indefinitely, and an account is
  // never left stranded at zero. The UPDATE is guarded with neq(period) so a
  // concurrent reconciliation can never double-apply the same month, and the
  // ledger entry is only written when this call actually changed the row.
  const next = Math.max(row.balance ?? 0, allowance);
  const delta = next - (row.balance ?? 0);
  const { data: updated } = await supabaseAdmin
    .from("credits")
    .update({ balance: next, last_daily_claim: periodDate })
    .eq("user_id", userId)
    .neq("last_daily_claim", periodDate)
    .select();
  if (updated && updated.length > 0 && delta > 0) {
    await supabaseAdmin.from("credit_ledger").insert({
      user_id: userId,
      delta,
      reason: `Monthly allowance — ${period}`,
    });
  }
  return { balance: next, period, allowance };
}

// Ensures profile + credits exist, grants welcome bonus, tops up monthly allowance.
export const ensureUserSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId, claims } = context;
    const email = (claims as { email?: string }).email ?? null;

    // Profile
    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (!existingProfile) {
      const meta = (claims as { user_metadata?: Record<string, string> }).user_metadata ?? {};
      const displayName = meta.display_name || meta.username || (email ? email.split("@")[0] : "Black Hole Builder");
      const insertData: Record<string, unknown> = {
        id: userId,
        display_name: displayName,
        plan: "free",
        referral_code: genReferralCode(),
      };
      if (meta.username) insertData.username = meta.username;
      if (meta.company_name) insertData.company_name = meta.company_name;
      await supabase.from("profiles").insert(insertData as never);
    } else if (!existingProfile.referral_code) {
      await supabase
        .from("profiles")
        .update({ referral_code: genReferralCode() })
        .eq("id", userId);
    }

    // Credits (writes go through service role)
    await reconcileCredits(userId);

    const [{ data: profile }, { data: credits }, { data: isAdmin }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).single(),
      supabase.from("credits").select("*").eq("user_id", userId).single(),
      supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    ]);

    return { profile, credits, isOwner: !!isAdmin };
  });

export const getMe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: planRow } = await supabase
      .from("profiles")
      .select("plan")
      .eq("id", userId)
      .maybeSingle();
    // Reconcile first so the balance returned here is the real, current one.
    await reconcileCredits(userId, planRow?.plan);
    const [{ data: profile }, { data: credits }, { data: isAdmin }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("credits").select("*").eq("user_id", userId).maybeSingle(),
      supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    ]);
    return {
      profile,
      credits,
      userId,
      isOwner: !!isAdmin,
      monthlyAllowance: allowanceForPlan(planRow?.plan),
    };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { display_name?: string; avatar_url?: string }) =>
    z
      .object({ display_name: z.string().max(80).optional(), avatar_url: z.string().max(500).optional() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: profile, error } = await supabase
      .from("profiles")
      .update(data)
      .eq("id", userId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return profile;
  });

export const getLedger = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data } = await supabase
      .from("credit_ledger")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    return data ?? [];
  });

// Usage stats for the usage dashboard
export const getUsageStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [creditsRes, ledgerRes] = await Promise.all([
      supabase.from("credits").select("balance, last_daily_claim").eq("user_id", userId).maybeSingle(),
      supabase
        .from("credit_ledger")
        .select("delta, reason, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    const balance = creditsRes.data?.balance ?? 0;
    const lastReset = creditsRes.data?.last_daily_claim ?? thisMonth();
    const ledger = ledgerRes.data ?? [];

    // Calculate this month's spend
    const monthStart = `${thisMonth()}-01`;
    const monthlySpend = ledger
      .filter((l) => l.created_at >= monthStart && l.delta < 0)
      .reduce((s, l) => s + Math.abs(l.delta), 0);

    // Next reset date
    const now = new Date();
    const nextReset = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    return {
      balance,
      monthlyAllowance: MONTHLY_TOPUP,
      monthlySpend,
      usedPercent: Math.min(100, Math.round((monthlySpend / MONTHLY_TOPUP) * 100)),
      lastReset,
      nextReset: nextReset.toISOString(),
      recentActivity: ledger.slice(0, 20),
    };
  });

export const getReferralInfo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: profile } = await supabase
      .from("profiles")
      .select("referral_code")
      .eq("id", userId)
      .maybeSingle();
    const { count } = await supabase
      .from("referrals")
      .select("id", { count: "exact", head: true })
      .eq("referrer_id", userId);
    return {
      code: profile?.referral_code ?? null,
      invitedCount: count ?? 0,
      bonus: REFERRAL_BONUS,
    };
  });

export const redeemReferral = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { code: string }) =>
    z.object({ code: z.string().min(3).max(20) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const code = data.code.trim().toUpperCase();

    const { data: existing } = await supabase
      .from("referrals")
      .select("id")
      .eq("referred_id", userId)
      .maybeSingle();
    if (existing) return { ok: false, reason: "already_redeemed" as const };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: referrer } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("referral_code", code)
      .maybeSingle();
    if (!referrer) return { ok: false, reason: "invalid_code" as const };
    if (referrer.id === userId) return { ok: false, reason: "self" as const };

    const { error: refErr } = await supabaseAdmin
      .from("referrals")
      .insert({ referrer_id: referrer.id, referred_id: userId });
    if (refErr) return { ok: false, reason: "already_redeemed" as const };

    for (const uid of [referrer.id, userId]) {
      const { data: c } = await supabaseAdmin
        .from("credits")
        .select("balance")
        .eq("user_id", uid)
        .maybeSingle();
      const base = c?.balance ?? 0;
      await supabaseAdmin
        .from("credits")
        .upsert({ user_id: uid, balance: base + REFERRAL_BONUS }, { onConflict: "user_id" });
      await supabaseAdmin.from("credit_ledger").insert({
        user_id: uid,
        delta: REFERRAL_BONUS,
        reason: uid === userId ? "Referral bonus (joined via invite)" : "Referral bonus (invited a friend)",
      });
    }

    return { ok: true, bonus: REFERRAL_BONUS };
  });

// ===================== OWNER / ADMIN PANEL =====================

type AuthedCtx = {
  supabase: { rpc: (fn: "is_owner", args: { _user_id: string }) => Promise<{ data: boolean | null }> };
  userId: string;
};

async function assertOwner(context: AuthedCtx) {
  const { data: isAdmin } = await context.supabase.rpc("is_owner", {
    _user_id: context.userId,
  });
  if (!isAdmin) throw new Error("Forbidden: owner access only");
}

export const getOwnerStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertOwner(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const [profiles, projects, published, credits, ledger, referrals] = await Promise.all([
      supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
      supabaseAdmin.from("projects").select("id", { count: "exact", head: true }),
      supabaseAdmin.from("projects").select("id", { count: "exact", head: true }).eq("published", true),
      supabaseAdmin.from("credits").select("balance"),
      supabaseAdmin.from("credit_ledger").select("delta"),
      supabaseAdmin.from("referrals").select("id", { count: "exact", head: true }),
    ]);

    const totalCredits = (credits.data ?? []).reduce((s, c) => s + (c.balance ?? 0), 0);
    const creditsIssued = (ledger.data ?? [])
      .filter((l) => l.delta > 0)
      .reduce((s, l) => s + l.delta, 0);
    const creditsSpent = (ledger.data ?? [])
      .filter((l) => l.delta < 0)
      .reduce((s, l) => s + Math.abs(l.delta), 0);

    return {
      users: profiles.count ?? 0,
      projects: projects.count ?? 0,
      published: published.count ?? 0,
      referrals: referrals.count ?? 0,
      totalCredits,
      creditsIssued,
      creditsSpent,
    };
  });

export const getOwnerUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertOwner(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, display_name, plan, referral_code, created_at")
      .order("created_at", { ascending: false })
      .limit(100);

    const ids = (profiles ?? []).map((p) => p.id);
    const [{ data: credits }, { data: projects }] = await Promise.all([
      supabaseAdmin.from("credits").select("user_id, balance").in("user_id", ids),
      supabaseAdmin.from("projects").select("user_id").in("user_id", ids),
    ]);
    const creditMap = new Map((credits ?? []).map((c) => [c.user_id, c.balance]));
    const projCount = new Map<string, number>();
    (projects ?? []).forEach((p) => projCount.set(p.user_id, (projCount.get(p.user_id) ?? 0) + 1));

    return (profiles ?? []).map((p) => ({
      id: p.id,
      display_name: p.display_name,
      plan: p.plan,
      referral_code: p.referral_code,
      created_at: p.created_at,
      balance: creditMap.get(p.id) ?? 0,
      projects: projCount.get(p.id) ?? 0,
    }));
  });

export const getOwnerProjects = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertOwner(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("projects")
      .select("id, name, slug, published, status, created_at")
      .order("created_at", { ascending: false })
      .limit(60);
    return data ?? [];
  });

export const ownerGrantCredits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { targetUserId: string; amount: number }) =>
    z.object({ targetUserId: z.string().uuid(), amount: z.number().int().min(-1000).max(10000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertOwner(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: c } = await supabaseAdmin
      .from("credits")
      .select("balance")
      .eq("user_id", data.targetUserId)
      .maybeSingle();
    const base = c?.balance ?? 0;
    const next = Math.max(0, base + data.amount);
    await supabaseAdmin
      .from("credits")
      .upsert({ user_id: data.targetUserId, balance: next }, { onConflict: "user_id" });
    await supabaseAdmin.from("credit_ledger").insert({
      user_id: data.targetUserId,
      delta: data.amount,
      reason: "Adjustment by Black Hole owner",
    });
    return { ok: true, balance: next };
  });

export const ownerSetUserPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { targetUserId: string; plan: "free" | "pro" }) =>
    z.object({ targetUserId: z.string().uuid(), plan: z.enum(["free", "pro"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertOwner(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("profiles").update({ plan: data.plan }).eq("id", data.targetUserId);
    return { ok: true };
  });
