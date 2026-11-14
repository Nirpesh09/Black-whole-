import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { FABLE_MONTHLY_LIMIT_USD } from "./fable-models";

/** Live Fable status for the signed-in user — drives the section Fable control and the sidebar balance card. */
export const getFableStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    const { getCoarenaKey } = await import("@/lib/ai-gateway.server");
    const {
      getFableSpendMicrocents,
      getFablePurchasedMicrocents,
      getFableEffectiveLimitMicrocents,
      isCoarenaExhaustedToday,
      isFableOwner,
    } = await import("@/lib/fable-limit.server");
    const keyConfigured = !!getCoarenaKey();
    const [spentMicrocents, purchasedMicrocents, limitMicrocents, unlimited] =
      keyConfigured
        ? await Promise.all([
            getFableSpendMicrocents(userId),
            getFablePurchasedMicrocents(userId),
            getFableEffectiveLimitMicrocents(userId),
            isFableOwner(userId),
          ])
        : [0, 0, FABLE_MONTHLY_LIMIT_USD * 1_000_000, false];
    return {
      keyConfigured,
      /** The owner has no monthly cap — the sidebar shows "Unlimited". */
      unlimited,
      /** Under the effective monthly cap ($2 base + purchased balance),
       *  or unlimited for the owner. */
      allowed: keyConfigured && (unlimited || spentMicrocents < limitMicrocents),
      spentUsd: Math.round((spentMicrocents / 1_000_000) * 100) / 100,
      /** Effective limit this month, $2 base + purchased balance. */
      limitUsd: Math.round((limitMicrocents / 1_000_000) * 100) / 100,
      /** Purchased Fable credit still unused. */
      purchasedUsd: Math.round((purchasedMicrocents / 1_000_000) * 100) / 100,
      exhaustedToday: isCoarenaExhaustedToday(),
    };
  });
