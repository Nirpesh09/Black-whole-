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
    return {
      plan,
      isPro: isPro || !!isOwner,
      isPremium,
      isOwner: !!isOwner,
      ultraBalance: isOwner ? Math.max(ultraBalance, ULTRA_MONTHLY_CREDITS) : ultraBalance,
      included: ULTRA_MONTHLY_CREDITS,
    };
  });

/**
 * Spends one Ultra run. Returns `{ ok: false, reason }` instead of throwing so
 * the UI can open the upgrade / top-up popup with the right message.
 */
export const consumeUltraCredit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ plan }, { data: isOwner }] = await Promise.all([
      readPlan(supabase as never, userId),
      supabase.rpc("is_owner", { _user_id: userId }),
    ]);
    if (isOwner) return { ok: true as const, remaining: ULTRA_MONTHLY_CREDITS };

    if (plan !== "premium") {
      return { ok: false as const, reason: "plan" as const, remaining: 0 };
    }

    const balance = await reconcileUltra(userId, true);
    if (balance <= 0) {
      return { ok: false as const, reason: "credits" as const, remaining: 0 };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const remaining = balance - 1;
    await supabaseAdmin
      .from("credits")
      .update({ ultra_balance: remaining } as never)
      .eq("user_id", userId);
    await supabaseAdmin.from("credit_ledger").insert({
      user_id: userId,
      delta: 0,
      reason: "Ultra run (1 Ultra credit)",
    });
    return { ok: true as const, remaining };
  });
