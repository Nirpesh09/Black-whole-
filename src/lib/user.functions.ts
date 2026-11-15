import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { ULTRA_MONTHLY_CREDITS } from "./plans";

/**
 * Billing model (Oct 2026): standard builds are NOT metered.
 *   free    — you build with your own connected provider key.
 *   pro     — hosted Power & Max builds are included in the plan.
 *   premium — everything in Pro plus Ultra runs (frontier models like GPT-6)
 *             on workspace keys. Ultra runs are the ONLY metered resource.
 * The credits row still exists for every account because it carries
 * ultra_balance / ultra_period, the Ultra-run allowance.
 */
export const REFERRAL_BONUS_ULTRA_RUNS = 1;

function genReferralCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 7; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

/**
 * Credits are NOT metered for Free or Pro users: Free builds on the user's
 * own provider key and Pro's hosted Power & Max modes are included in the
 * plan. This only makes sure the credits row exists — it carries ultra_balance,
 * the Ultra-run allowance for the Premium plan. Race-proof via ON CONFLICT
 * DO NOTHING, and it never writes grants or ledger entries.
 */
async function reconcileCredits(userId: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin
    .from("credits")
    .upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true });
}

// Ensures profile + credits row exist (Ultra-run carrier). No credit grants — builds are unmetered.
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
      const displayName = meta.display_name || meta.username || (email ? email.split("@")[0] : "Black Whole Builder");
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

    // Provider identity: Google/GitHub name + photo land on the profile the
    // first time the account signs in, and the provider is recorded.
    const { syncProviderIdentity } = await import("@/lib/identity.server");
    await syncProviderIdentity(userId, claims as never);

    // Credits (writes go through service role)
    await reconcileCredits(userId);

    const { welcomeAfterSignIn } = await import('./welcome-email.server');
    await welcomeAfterSignIn(userId);

    const [{ data: profile }, { data: credits }, { data: isAdmin }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).single(),
      supabase.from("credits").select("*").eq("user_id", userId).single(),
      supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    ]);

    const identity = await (await import("@/lib/identity.server"))
      .resolveIdentity(userId)
      .catch(() => null);

    return { profile, credits, identity, isOwner: !!isAdmin };
  });

export const getMe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId, claims } = context;
    const { syncProviderIdentity } = await import("@/lib/identity.server");
    await syncProviderIdentity(userId, claims as never);
    const { data: planRow } = await supabase
      .from("profiles")
      .select("plan")
      .eq("id", userId)
      .maybeSingle();
    // Reconcile first so the row (and its Ultra-run balance) is current.
    await reconcileCredits(userId);
    const { welcomeAfterSignIn } = await import('./welcome-email.server');
    await welcomeAfterSignIn(userId);
    const [{ data: profile }, { data: credits }, { data: isAdmin }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("credits").select("*").eq("user_id", userId).maybeSingle(),
      supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    ]);
    const identity = await (await import("@/lib/identity.server"))
      .resolveIdentity(userId)
      .catch(() => null);
    // The profile row's plan is stale for paid users (subscriptions is the
    // billing source of truth): return the effective plan so every surface
    // reading me.profile.plan — workspace menu, Billing, Usage — agrees.
    const effectivePlan = identity?.plan ?? (profile as { plan?: string } | null)?.plan ?? "free";
    return {
      profile: profile ? { ...profile, plan: effectivePlan } : profile,
      credits,
      identity,
      userId,
      isOwner: !!isAdmin,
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
    // Reconcile the monthly build-credit allotment on read, so the balance
    // (and the composer's credit pill) is fresh when the month rolls.
    // Best-effort: a credits hiccup must never break the usage page.
    try {
      const { reconciledBuildBalance } = await import("@/lib/credits.server");
      await reconciledBuildBalance(userId);
    } catch {
      /* ignore */
    }
    const [creditsRes, ledgerRes, profileRes, usageRes] = await Promise.all([
      supabase
        .from("credits")
        .select("balance, ultra_balance, ultra_period")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("credit_ledger")
        .select("delta, reason, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase.from("profiles").select("plan").eq("id", userId).maybeSingle(),
      // Step-level metering: what each finished run actually cost.
      (supabase.from as any)("usage_events")
        .select("run_id, units, charged, reason, tier, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(25),
    ]);

    const plan = ((profileRes.data as { plan?: string } | null)?.plan ?? "free") as string;
    // Effective plan (subscriptions-backed) so Usage agrees with Billing
    // and the workspace menu; falls back to the profile row.
    let effectivePlan = plan;
    try {
      const { resolveUserPlan } = await import("@/lib/credits.server");
      effectivePlan = await resolveUserPlan(userId);
    } catch {
      /* keep the profile plan */
    }
    const ultraBalance =
      (creditsRes.data as { ultra_balance?: number } | null)?.ultra_balance ?? 0;
    const ledger = (ledgerRes.data ?? []) as Array<{ delta: number; reason: string; created_at: string }>;

    // Next reset date — the Ultra allowance refreshes on the 1st.
    const now = new Date();
    const nextReset = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    return {
      plan: effectivePlan,
      isPremium: effectivePlan === "premium",
      balance: (creditsRes.data as { balance?: number } | null)?.balance ?? 0,
      ultraBalance,
      ultraMonthly: ULTRA_MONTHLY_CREDITS,
      nextReset: nextReset.toISOString(),
      recentActivity: ledger.slice(0, 20),
      stepCharges: ((usageRes.data ?? []) as Array<{
        run_id: string | null;
        units: number;
        charged: number;
        reason: string | null;
        tier: string | null;
        created_at: string;
      }>).map((row) => ({
        runId: row.run_id,
        units: row.units,
        charged: row.charged,
        reason: row.reason ?? "Run work",
        tier: row.tier ?? "standard",
        createdAt: row.created_at,
      })),
      stepChargedThisMonth: ((usageRes.data ?? []) as Array<{ charged: number; created_at: string }>)
        .filter((row) => {
          const d = new Date(row.created_at);
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        })
        .reduce((sum, row) => sum + (row.charged ?? 0), 0),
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
    // Older accounts never got a code (ensureUserSetup only backfills on
    // its own path): generate one now so the invite link is never empty.
    let code = profile?.referral_code ?? null;
    if (!code) {
      code = genReferralCode();
      try {
        await supabase.from("profiles").update({ referral_code: code }).eq("id", userId);
      } catch {
        code = null;
      }
    }
    return {
      code,
      invitedCount: count ?? 0,
      bonus: REFERRAL_BONUS_ULTRA_RUNS,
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

    // Referral rewards are Ultra runs now — standard builds are not metered.
    // Batched: one read + one upsert + one ledger insert for both users
    // (was 2 sequential select/upsert/insert round-trips per user).
    const bonusUids = [referrer.id, userId];
    const { data: balances } = await supabaseAdmin
      .from("credits")
      .select("user_id, ultra_balance")
      .in("user_id", bonusUids);
    const balanceByUser = new Map(
      ((balances ?? []) as { user_id: string; ultra_balance?: number }[]).map((b) => [
        b.user_id,
        b.ultra_balance ?? 0,
      ]),
    );
    await supabaseAdmin
      .from("credits")
      .upsert(
        bonusUids.map((uid) => ({
          user_id: uid,
          ultra_balance: (balanceByUser.get(uid) ?? 0) + REFERRAL_BONUS_ULTRA_RUNS,
        })) as never,
        { onConflict: "user_id" },
      );
    await supabaseAdmin.from("credit_ledger").insert(
      bonusUids.map((uid) => ({
        user_id: uid,
        delta: 0,
        reason:
          uid === userId
            ? `Referral bonus (+${REFERRAL_BONUS_ULTRA_RUNS} Ultra run)`
            : `Referral bonus — invited a friend (+${REFERRAL_BONUS_ULTRA_RUNS} Ultra run)`,
      })) as never,
    );

    return { ok: true, bonus: REFERRAL_BONUS_ULTRA_RUNS };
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
      reason: "Adjustment by Black Whole owner",
    });
    return { ok: true, balance: next };
  });

export const ownerSetUserPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  // "ultra" is settable here so the owner can grant the Ultra plan (the
  // Fable gate reads profiles.plan === "ultra" — see hasFableAccess).
  // There is no priced Ultra tier in the catalogue yet; this is a grant,
  // not a sale.
  .inputValidator((d: { targetUserId: string; plan: "free" | "pro" | "premium" | "ultra" }) =>
    z.object({ targetUserId: z.string().uuid(), plan: z.enum(["free", "pro", "premium", "ultra"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertOwner(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("profiles").update({ plan: data.plan }).eq("id", data.targetUserId);
    return { ok: true };
  });

/**
 * Delete my own account, permanently (audit 12.3).
 *
 * Self-service on purpose: both the App Store and Google Play require it, and
 * a privacy policy that promises deletion is only true if the button exists.
 * Deleting the auth user cascades to every table keyed on auth.users(id)
 * (profiles, projects, messages, credits, keys), so it is a real delete and
 * not a flag. The caller can only ever delete themselves — the id comes from
 * the verified session, never from the request body.
 */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    if (!userId) throw new Error("Not signed in");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });
