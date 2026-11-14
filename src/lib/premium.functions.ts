import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ULTRA_MONTHLY_CREDITS } from "./plans";

function thisMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

type UltraRow = { ultra_balance?: number | null; ultra_period?: string | null };

/**
 * Real Ultra allowance reconciliation. Premium members are topped up to the
 * included monthly runs whenever the stored period is behind the current
 * month; purchased runs on top of the allowance are never taken away.
 */
async function reconcileUltra(userId: string, isPremium: boolean): Promise<number> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const period = thisMonth();

  const { data } = await supabaseAdmin
    .from("credits")
    .select("ultra_balance, ultra_period")
    .eq("user_id", userId)
    .maybeSingle();
  const row = (data ?? null) as UltraRow | null;
  const balance = row?.ultra_balance ?? 0;
  if (!row) return 0;
  if (!isPremium) return balance;
  if ((row.ultra_period ?? "") === period) return balance;

  const next = Math.max(balance, ULTRA_MONTHLY_CREDITS);
  await supabaseAdmin
    .from("credits")
    .update({ ultra_balance: next, ultra_period: period } as never)
    .eq("user_id", userId);
  return next;
}

async function readPlan(
  supabase: { from: (t: string) => any },
  userId: string,
): Promise<{ plan: string; isPro: boolean }> {
  const { data } = await supabase
    .from("subscriptions")
    .select("status, plan")
    .eq("user_id", userId)
    .maybeSingle();
  const status = (data as { status?: string } | null)?.status ?? "free";
  const plan = (data as { plan?: string } | null)?.plan ?? "free";
  const isPro = status === "pro" || plan === "pro" || plan === "premium";
  return { plan, isPro };
}

/** Current plan + the real number of Ultra runs left this month. */
export const getPremiumStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ plan, isPro }, { data: isOwner }] = await Promise.all([
      readPlan(supabase as never, userId),
      supabase.rpc("is_owner", { _user_id: userId }),
    ]);
    const isPremium = plan === "premium" || !!isOwner;
    const ultraBalance = await reconcileUltra(userId, isPremium);
    // Fable's Ultra gate, server-side (see hasFableAccess in
    // fable-limit.server.ts): plan "ultra", or staff per resolveIdentity's
    // tick (owner / super_admin / admin). Premium alone is NOT Ultra.
    const identity = await (await import("@/lib/identity.server"))
      .resolveIdentity(userId)
      .catch(() => null);
    const isStaff = !!identity?.tick;
    const isUltra = identity?.plan === "ultra" || isStaff;
    return {
      plan,
      isPro: isPro || !!isOwner,
      isPremium,
      isOwner: !!isOwner,
      /** Fable access: Ultra plan, or staff. */
      isUltra,
      isStaff,
      ultraBalance: isOwner ? Math.max(ultraBalance, ULTRA_MONTHLY_CREDITS) : ultraBalance,
      included: ULTRA_MONTHLY_CREDITS,
    };
  });

/**
 * (consumeUltraCredit was deleted in the auto-router redesign: deep runs
 * are charged in build credits like every other run — see credits.server.ts.
 * getPremiumStatus above remains for plan/allowance display only.)
 */
