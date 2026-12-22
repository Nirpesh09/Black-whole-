import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PAYMENT_PRODUCTS, targetForPrice } from "@/lib/payment-catalog";

const input = z.object({
  priceId: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9_]+$/),
  environment: z.enum(["sandbox", "live"]),
});

/** Turns one of our own price names (e.g. "pro_monthly") into the provider's id. */
export const resolvePaddlePrice = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => input.parse(data))
  .handler(async ({ data, context }) => {
    const { requirePurchaseReady, requireNoExistingPaidPlan } =
      await import("@/lib/payment-readiness.server");
    const { resolvePrice } = await import("@/lib/paddle-billing.server");
    await requirePurchaseReady("card", data.environment, context.userId);
    const target = targetForPrice(data.priceId);
    if (!target) throw new Error("Price not found");
    if (PAYMENT_PRODUCTS[target].kind === "plan")
      await requireNoExistingPaidPlan(context.userId, data.environment);
    return resolvePrice(data.environment, target);
  });
