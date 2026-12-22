import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isPaymentTarget, planChangeMode } from "./payment-catalog";

const envInput = z.object({ environment: z.enum(["sandbox", "live"]) });
const buyInput = envInput.extend({ target: z.string().refine(isPaymentTarget) });
const changeInput = envInput.extend({ plan: z.enum(["pro", "premium"]) });

export const getCheckoutReadiness = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => envInput.parse(data))
  .handler(async ({ data, context }) => {
    const { purchaseReadiness } = await import("./payment-readiness.server");
    return purchaseReadiness(data.environment, context.userId);
  });

export const prepareCardCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => buyInput.parse(data))
  .handler(async ({ data, context }) => {
    const { resolvePrice } = await import("./paddle-billing.server");
    const { requirePurchaseReady, requireNoExistingPaidPlan } =
      await import("./payment-readiness.server");
    await requirePurchaseReady("card", data.environment, context.userId);
    if (!isPaymentTarget(data.target)) throw new Error("Unknown product");
    if (data.target === "pro" || data.target === "premium") {
      await requireNoExistingPaidPlan(context.userId, data.environment);
    } else if (data.target.startsWith("fable_")) {
      const { resolveUserPlan } = await import("./credits.server");
      const { getStaffRole } = await import("./staff.server");
      if (
        (await resolveUserPlan(context.userId)) !== "ultra" &&
        !["owner", "super_admin", "admin"].includes(
          (await getStaffRole(context.supabase, context.userId)) ?? "",
        )
      )
        throw new Error("Fable credit purchases require Ultra access.");
    }
    return { priceId: await resolvePrice(data.environment, data.target), userId: context.userId };
  });

export const getCardBilling = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => envInput.parse(data))
  .handler(async ({ data, context }) => {
    const { readPaymentSubscription } = await import("./paddle-billing.server");
    return readPaymentSubscription(context.userId, data.environment);
  });

export const cancelCardSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => envInput.parse(data))
  .handler(async ({ data, context }) => {
    const { readPaymentSubscription } = await import("./paddle-billing.server");
    const { getPaddleClient } = await import("./paddle.server");
    const sub = await readPaymentSubscription(context.userId, data.environment);
    if (!sub) throw new Error("No current card subscription.");
    await getPaddleClient(data.environment).subscriptions.cancel(sub.id, {
      effectiveFrom: "next_billing_period",
    });
    return {
      message: "Cancellation requested. Your paid features stay until the current month ends.",
    };
  });

export const previewCardPlanChange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => changeInput.parse(data))
  .handler(async ({ data, context }) => {
    const { requirePurchaseReady } = await import("./payment-readiness.server");
    await requirePurchaseReady("card", data.environment, context.userId);
    const { readPaymentSubscription, resolvePrice } = await import("./paddle-billing.server");
    const { getPaddleClient } = await import("./paddle.server");
    const sub = await readPaymentSubscription(context.userId, data.environment);
    if (!sub || sub.status !== "active" || sub.cancel_at_period_end)
      throw new Error("An active, renewing card subscription is required.");
    const mode = planChangeMode(sub.plan, data.plan);
    const preview = await getPaddleClient(data.environment).subscriptions.previewUpdate(sub.id, {
      items: [{ priceId: await resolvePrice(data.environment, data.plan), quantity: 1 }],
      prorationBillingMode: mode,
      onPaymentFailure: "prevent_change",
    });
    return {
      immediate: mode !== "do_not_bill",
      amount: preview.immediateTransaction?.details.totals.total ?? "0",
      currency: preview.currencyCode,
      effectiveAt: sub.current_period_end,
    };
  });

export const changeCardPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => changeInput.extend({ confirmedAmount: z.string() }).parse(data))
  .handler(async ({ data, context }) => {
    const { requirePurchaseReady } = await import("./payment-readiness.server");
    await requirePurchaseReady("card", data.environment, context.userId);
    const { readPaymentSubscription, resolvePrice } = await import("./paddle-billing.server");
    const { getPaddleClient } = await import("./paddle.server");
    const sub = await readPaymentSubscription(context.userId, data.environment);
    if (!sub || sub.status !== "active" || sub.cancel_at_period_end)
      throw new Error("An active, renewing card subscription is required.");
    const mode = planChangeMode(sub.plan, data.plan);
    const update = {
      items: [{ priceId: await resolvePrice(data.environment, data.plan), quantity: 1 }],
      prorationBillingMode: mode,
      onPaymentFailure: "prevent_change" as const,
    };
    const client = getPaddleClient(data.environment);
    const preview = await client.subscriptions.previewUpdate(sub.id, update);
    if ((preview.immediateTransaction?.details.totals.total ?? "0") !== data.confirmedAmount)
      throw new Error("The amount changed. Please review the plan change again.");
    await client.subscriptions.update(sub.id, update);
    return {
      message:
        mode === "do_not_bill"
          ? "Pro will start at your next renewal. Premium access stays until then."
          : "Upgrade requested. Premium activates after payment is confirmed.",
    };
  });

export const openCardPortal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => envInput.parse(data))
  .handler(async ({ data, context }) => {
    const { readPaymentSubscription } = await import("./paddle-billing.server");
    const { getPaddleClient } = await import("./paddle.server");
    const sub = await readPaymentSubscription(context.userId, data.environment);
    if (!sub) throw new Error("No current card subscription.");
    const session = await getPaddleClient(sub.environment).customerPortalSessions.create(
      sub.customer_id,
      [sub.id],
    );
    return { url: session.urls.general.overview };
  });
