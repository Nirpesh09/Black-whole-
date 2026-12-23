import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { FABLE_MONTHLY_LIMIT_USD } from "./fable-models";

/** Live Fable status for the signed-in user — drives the section Fable control and the sidebar balance card. */
export const getFableStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    const { getCoarenaKey } = await import("@/lib/ai-gateway.server");
    const { getFableBalance, isCoarenaExhaustedToday, isFableOwner } =
      await import("@/lib/fable-limit.server");
    const keyConfigured = !!getCoarenaKey();
    const [balance, unlimited] = keyConfigured
      ? await Promise.all([getFableBalance(userId), isFableOwner(userId)])
      : ([{ spent: 0, purchased: 0, limit: FABLE_MONTHLY_LIMIT_USD * 1_000_000 }, false] as const);
    const {
      spent: spentMicrocents,
      purchased: purchasedMicrocents,
      limit: limitMicrocents,
    } = balance;
    return {
      keyConfigured,
      /** The owner has no monthly cap — the sidebar shows "Unlimited". */
      unlimited,
      /** Under the effective monthly cap,
       *  or unlimited for the owner. */
      allowed: keyConfigured && (unlimited || spentMicrocents < limitMicrocents),
      spentUsd: Math.round((spentMicrocents / 1_000_000) * 100) / 100,
      /** Usage to date plus remaining base and purchased credit. */
      limitUsd: Math.round((limitMicrocents / 1_000_000) * 100) / 100,
      /** Purchased Fable credit still unused. */
      purchasedUsd: Math.round((purchasedMicrocents / 1_000_000) * 100) / 100,
      exhaustedToday: isCoarenaExhaustedToday(),
    };
  });
