import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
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
    if (error) {
      console.error("[user] updateProfile failed:", error.message);
      throw new Error("Could not save your profile.");
    }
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
      // Fail closed (audit 3.2): never fall back to the profile plan —
      // a stale self-promoted row must not resurrect paid access here.
      effectivePlan = "free";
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
  // "ultra" is settable here so the owner can grant the Ultra plan.
  // There is no priced Ultra tier in the catalogue yet; this is a grant,
  // not a sale.
  // Audit 3.2: plan is derived server-side from `subscriptions` only
  // (resolveUserPlan), so the grant MUST be mirrored there — a
  // profiles-only write is no longer honoured. Same mapping as
  // setUserPlan: a grant is an active subscription with no expiry
  // (current_period_end NULL = admin grant); "free" cancels it.
  .inputValidator((d: { targetUserId: string; plan: "free" | "pro" | "premium" | "ultra" }) =>
    z.object({ targetUserId: z.string().uuid(), plan: z.enum(["free", "pro", "premium", "ultra"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertOwner(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("profiles").update({ plan: data.plan }).eq("id", data.targetUserId);
    await supabaseAdmin.from("subscriptions").upsert(
      {
        user_id: data.targetUserId,
        plan: data.plan,
        status: data.plan === "free" ? "canceled" : "active",
        current_period_end: null,
      },
      { onConflict: "user_id" },
    );
    return { ok: true };
  });

/**
 * Delete my own account, permanently (audit 12.3).
 *
 * Self-service on purpose: both the App Store and Google Play require it, and
 * a privacy policy that promises deletion is only true if the button exists.
 * The caller can only ever delete themselves — the id comes from the verified
 * session, never from the request body.
 *
 * Order matters: cleanup runs first, while the user row still exists, and
 * deleteUser runs last — its FK cascades then remove the remaining rows
 * (profiles, projects, messages, credits, keys). What the cascades do NOT
 * cover is deleted here explicitly:
 * - Published sites + games are unpublished first. The public site is
 *   served from the projects row, so clearing published/published_html
 *   takes the live URL down even if the row delete were ever delayed.
 *   (The Cloudflare worker that serves /p/<slug> lives outside this
 *   repo — if it ever caches HTML elsewhere, that cache is a live-app
 *   item to verify with a test-account delete.)
 * - Storage objects are never cascade-deleted by Supabase, so every
 *   object under the user's own prefixes is removed (avatars, screenshots,
 *   project-assets, war-room attachments, game thumbnails).
 * - Watcher rows do not cascade: visitor_sessions is ON DELETE SET NULL
 *   and watcher_bans.user_id has no ON DELETE action at all, so a ban row
 *   would make deleteUser fail outright. Sessions, their errors, and the
 *   user's bans are deleted explicitly.
 * - War-room messages + person row are keyed by email/display name, not
 *   by user id, so they are removed by email match.
 * - Payment customers: Razorpay creates no customer objects (Orders API
 *   only), so there is nothing to close there. A Stripe customer exists
 *   only if the Stripe-fallback checkout was used; its id lives on the
 *   subscriptions row (which cascades), but the Stripe-side customer is
 *   NOT deleted here — no Stripe secret is available to this function.
 *   That is a manual/dashboard step (see the audit status file).
 *
 * Every cleanup step is best-effort and logged server-side: a cleanup
 * failure never blocks the account delete itself, and the outcome is
 * reported in the return value so the UI (and the owner, via logs) can
 * see what was left behind.
 */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  // Takes no input by design (the id always comes from the verified
  // session). The empty-object validator keeps the existing
  // `deleteAccount({ data: {} })` call site type-correct.
  .inputValidator((_d: unknown) => z.object({}).parse(_d))
  .handler(async ({ context }) => {
    const { userId } = context;
    if (!userId) throw new Error("Not signed in");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const warnings: string[] = [];
    let sitesUnpublished = 0;
    let gamesUnpublished = 0;
    let storageRemoved = 0;
    let watcherRemoved = 0;
    let roomRemoved = 0;

    const fail = (area: string, e: unknown) => {
      console.error(`[deleteMyAccount] ${area} cleanup failed:`, e instanceof Error ? e.message : e);
      warnings.push(area);
    };

    // The user's email: matches watcher_bans.user_email and the war-room
    // person row (keyed by email).
    let email: string | null = null;
    try {
      const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
      email = data?.user?.email ?? null;
    } catch (e) {
      fail("load-user", e);
    }

    // Remove every object under one Storage prefix (paged, bounded).
    const removePrefix = async (bucket: string, prefix: string) => {
      let offset = 0;
      for (let page = 0; page < 5; page++) {
        const { data, error } = await supabaseAdmin.storage
          .from(bucket)
          .list(prefix, { limit: 1000, offset });
        if (error) throw error;
        const items = (data ?? []).filter((o: { name?: string }) => o.name);
        if (!items.length) return;
        const paths = items.map((o: { name: string }) => `${prefix}/${o.name}`);
        const { error: rmErr } = await supabaseAdmin.storage.from(bucket).remove(paths);
        if (rmErr) throw rmErr;
        storageRemoved += paths.length;
        if (items.length < 1000) return;
        offset += 1000;
      }
    };

    // 1. Unpublish sites and games; drop their stored files.
    try {
      const { data: projects, error: pErr } = await supabaseAdmin
        .from("projects")
        .select("id")
        .eq("user_id", userId);
      if (pErr) throw pErr;
      const projectIds = (projects ?? []).map((p: { id: string }) => p.id);
      const { data: published, error: pubErr } = await supabaseAdmin
        .from("projects")
        .select("id")
        .eq("user_id", userId)
        .eq("published", true);
      if (pubErr) throw pubErr;
      const publishedIds = (published ?? []).map((p: { id: string }) => p.id);
      if (publishedIds.length) {
        const { error } = await supabaseAdmin
          .from("projects")
          .update({ published: false, published_html: null, status: "draft" })
          .in("id", publishedIds);
        if (error) throw error;
        sitesUnpublished = publishedIds.length;
      }
      for (const pid of projectIds) {
        await removePrefix("project-assets", pid);
      }
      const { data: games, error: gErr } = await supabaseAdmin
        .from("games")
        .select("id")
        .eq("user_id", userId);
      if (gErr) throw gErr;
      const gameIds = (games ?? []).map((g: { id: string }) => g.id);
      if (gameIds.length) {
        const { error } = await supabaseAdmin
          .from("games")
          .update({ published: false, status: "draft" })
          .in("id", gameIds);
        if (error) throw error;
        gamesUnpublished = gameIds.length;
        const thumbPaths = gameIds.map((id) => `game-thumbs/${id}.jpg`);
        const { error: rmErr } = await supabaseAdmin.storage.from("avatars").remove(thumbPaths);
        if (rmErr) throw rmErr;
        storageRemoved += thumbPaths.length;
      }
    } catch (e) {
      fail("sites-and-games", e);
    }

    // 2. The user's own Storage objects.
    try {
      await removePrefix("avatars", userId);
      await removePrefix("screenshots", `agent/${userId}`);
      await removePrefix("screenshots", `browser/${userId}`);
    } catch (e) {
      fail("storage", e);
    }

    // 3. Watcher rows: sessions, their errors, and the user's bans.
    // (Errors first: they reference sessions with ON DELETE SET NULL, so
    // deleting the sessions first would orphan them.)
    try {
      // The watcher tables are not in the generated Database types —
      // use the untyped client for them (same as watcherDb() in
      // watcher.server.ts). The typed supabaseAdmin would reject the
      // table names at compile time.
      const adminDb: SupabaseClient = supabaseAdmin;
      const { data: sessions, error: sErr } = await adminDb
        .from("visitor_sessions")
        .select("id")
        .eq("user_id", userId);
      if (sErr) throw sErr;
      const sessionIds = (sessions ?? []).map((s: { id: string }) => s.id);
      if (sessionIds.length) {
        const { error: eErr } = await adminDb
          .from("watcher_errors")
          .delete()
          .in("visitor_id", sessionIds);
        if (eErr) throw eErr;
        const { error: dErr, count } = await adminDb
          .from("visitor_sessions")
          .delete({ count: "exact" })
          .in("id", sessionIds);
        if (dErr) throw dErr;
        watcherRemoved += count ?? sessionIds.length;
      }
      const { error: bErr, count: bCount } = await adminDb
        .from("watcher_bans")
        .delete({ count: "exact" })
        .eq("user_id", userId);
      if (bErr) throw bErr;
      watcherRemoved += bCount ?? 0;
      if (email) {
        const { error: beErr, count: beCount } = await adminDb
          .from("watcher_bans")
          .delete({ count: "exact" })
          .eq("user_email", email);
        if (beErr) throw beErr;
        watcherRemoved += beCount ?? 0;
      }
    } catch (e) {
      fail("watcher", e);
    }

    // 4. War-room: the person's messages (with their attachments) and
    // their roster row, matched by email / display name.
    try {
      if (email) {
        const { data: person } = await supabaseAdmin
          .from("agent_room_people")
          .select("display_name")
          .eq("email", email.toLowerCase())
          .maybeSingle();
        const authorName = person?.display_name as string | undefined;
        if (authorName) {
          const { data: messages, error: mErr } = await supabaseAdmin
            .from("agent_room_messages")
            .select("id, attachment_url")
            .eq("author", authorName);
          if (mErr) throw mErr;
          const rows = messages ?? [];
          const paths = rows
            .map((m: { attachment_url?: string | null }) => {
              const url = m.attachment_url ?? "";
              const marker = "/war-room/";
              const at = url.indexOf(marker);
              return at >= 0 ? url.slice(at + marker.length) : "";
            })
            .filter(Boolean);
          if (paths.length) {
            const { error: rmErr } = await supabaseAdmin.storage.from("war-room").remove(paths);
            if (rmErr) throw rmErr;
            storageRemoved += paths.length;
          }
          if (rows.length) {
            const { error: dErr } = await supabaseAdmin
              .from("agent_room_messages")
              .delete()
              .in("id", rows.map((m: { id: string }) => m.id));
            if (dErr) throw dErr;
            roomRemoved += rows.length;
          }
        }
        const { error: pErr } = await supabaseAdmin
          .from("agent_room_people")
          .delete()
          .eq("email", email.toLowerCase());
        if (pErr) throw pErr;
      }
    } catch (e) {
      fail("war-room", e);
    }

    // 5. The account itself — FK cascades take the remaining rows.
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) {
      console.error("[deleteMyAccount] deleteUser failed:", error.message);
      throw new Error("Could not delete the account.");
    }
    return {
      ok: true as const,
      cleanup: { sitesUnpublished, gamesUnpublished, storageRemoved, watcherRemoved, roomRemoved, warnings },
    };
  });
