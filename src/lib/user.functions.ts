import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const STARTUP_CREDITS = 10;
const DAILY_CREDITS = 5;
export const REFERRAL_BONUS = 10;
export const OWNER_EMAIL = "parulnirpesh@gmail.com";

function today() {
  return new Date().toISOString().slice(0, 10);
}

function genReferralCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 7; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

// Ensures profile + credits exist, grants startup bonus once, tops up daily
// credits, assigns a referral code, and seeds the owner/admin role.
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
      const displayName = meta.display_name || meta.username || (email ? email.split("@")[0] : "Warp Builder");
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

    // Owner/admin role seeding
    if (email && email.toLowerCase() === OWNER_EMAIL) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: userId, role: "admin" }, { onConflict: "user_id,role" });
    }

    // Credits (writes go through the service role; users cannot mutate credits/ledger directly)
    const { supabaseAdmin: creditAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existingCredits } = await supabase
      .from("credits")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (!existingCredits) {
      await creditAdmin.from("credits").insert({
        user_id: userId,
        balance: STARTUP_CREDITS,
        last_daily_claim: today(),
      });
      await creditAdmin.from("credit_ledger").insert({
        user_id: userId,
        delta: STARTUP_CREDITS,
        reason: "Welcome bonus",
      });
    } else if (existingCredits.last_daily_claim !== today()) {
      const newBalance = existingCredits.balance + DAILY_CREDITS;
      await creditAdmin
        .from("credits")
        .update({ balance: newBalance, last_daily_claim: today() })
        .eq("user_id", userId);
      await creditAdmin.from("credit_ledger").insert({
        user_id: userId,
        delta: DAILY_CREDITS,
        reason: "Daily credits",
      });
    }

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
    const [{ data: profile }, { data: credits }, { data: isAdmin }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("credits").select("*").eq("user_id", userId).maybeSingle(),
      supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    ]);
    return { profile, credits, userId, isOwner: !!isAdmin };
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

export const setPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { plan: "free" | "pro" }) =>
    z.object({ plan: z.enum(["free", "pro"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: profile, error } = await supabase
      .from("profiles")
      .update({ plan: data.plan })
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
      .limit(30);
    return data ?? [];
  });

// Referral stats for the current user (code + how many people they referred).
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

// Redeems a referral code for the signed-in (new) user. Both the referrer and
// the new user receive REFERRAL_BONUS credits. Idempotent: a user can only be
// referred once.
export const redeemReferral = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { code: string }) =>
    z.object({ code: z.string().min(3).max(20) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const code = data.code.trim().toUpperCase();

    // Already referred?
    const { data: existing } = await supabase
      .from("referrals")
      .select("id")
      .eq("referred_id", userId)
      .maybeSingle();
    if (existing) return { ok: false, reason: "already_redeemed" as const };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Find referrer by code
    const { data: referrer } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("referral_code", code)
      .maybeSingle();
    if (!referrer) return { ok: false, reason: "invalid_code" as const };
    if (referrer.id === userId) return { ok: false, reason: "self" as const };

    // Record the referral (unique on referred_id guards against races)
    const { error: refErr } = await supabaseAdmin
      .from("referrals")
      .insert({ referrer_id: referrer.id, referred_id: userId });
    if (refErr) return { ok: false, reason: "already_redeemed" as const };

    // Grant bonus to both via service role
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
  supabase: { rpc: (fn: "has_role", args: { _user_id: string; _role: "admin" }) => Promise<{ data: boolean | null }> };
  userId: string;
};

async function assertOwner(context: AuthedCtx) {
  const { data: isAdmin } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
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
    z.object({ targetUserId: z.string().uuid(), amount: z.number().int().min(-1000).max(1000) }).parse(d),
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
      reason: "Adjustment by Warp owner",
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
