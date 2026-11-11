import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { FABLE_MONTHLY_LIMIT_USD } from "./fable-models";

/** Live Fable status for the signed-in user — drives the prompt-bar picker. */
export const getFableStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    const { getCoarenaKey } = await import("@/lib/ai-gateway.server");
    const {
      getFableSpendMicrocents,
      isCoarenaExhaustedToday,
      FABLE_MONTHLY_LIMIT_MICROCENTS,
    } = await import("@/lib/fable-limit.server");
    const keyConfigured = !!getCoarenaKey();
    const spentMicrocents = keyConfigured ? await getFableSpendMicrocents(userId) : 0;
    return {
      keyConfigured,
      /** Under the $2 monthly cap (and key configured). */
      allowed: keyConfigured && spentMicrocents < FABLE_MONTHLY_LIMIT_MICROCENTS,
      spentUsd: Math.round((spentMicrocents / 1_000_000) * 100) / 100,
      limitUsd: FABLE_MONTHLY_LIMIT_USD,
      exhaustedToday: isCoarenaExhaustedToday(),
    };
  });
