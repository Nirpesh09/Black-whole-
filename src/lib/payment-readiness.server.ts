import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  evaluatePurchaseReadiness,
  parsePaymentSchema,
  unavailablePaymentSchema,
  hasRecurringCardSubscription,
  type PaymentEnvironment,
  type PaymentRail,
} from "./payment-readiness";
import { paidThrough } from "./payment-catalog";
import { getStaffRole } from "./staff.server";

const db = supabaseAdmin as unknown as SupabaseClient;

/** An explicit service-role-only RPC, never a client-supplied readiness flag. */
export async function readPaymentSchema() {
  try {
    const { data, error } = await db.rpc("bw_payment_readiness");
    if (error) return unavailablePaymentSchema;
    return parsePaymentSchema(data);
  } catch {
    return unavailablePaymentSchema;
  }
}

export function sandboxCardConfigured(): boolean {
  const env = process.env;
  return (
    env.BW_PADDLE_SANDBOX_CHECKOUT === "1" &&
    !!env.PADDLE_SANDBOX_API_KEY &&
    !!env.PAYMENTS_SANDBOX_WEBHOOK_SECRET &&
    !!env.LOVABLE_API_KEY &&
    env.PADDLE_SANDBOX_API_KEY !== env.PADDLE_LIVE_API_KEY &&
    env.PAYMENTS_SANDBOX_WEBHOOK_SECRET !== env.PAYMENTS_LIVE_WEBHOOK_SECRET
  );
}

export async function purchaseReadiness(environment: PaymentEnvironment, userId: string) {
  const schema = await readPaymentSchema();
  let sandboxOwner = false;
  if (environment === "sandbox") {
    try {
      sandboxOwner = (await getStaffRole(supabaseAdmin, userId)) === "owner";
    } catch {
      // An uncertain authorization check must fail closed.
    }
  }
  return evaluatePurchaseReadiness({
    environment,
    schema,
    sandboxOwner,
    sandboxConfigured: sandboxCardConfigured(),
  });
}

export async function requirePurchaseReady(
  rail: PaymentRail,
  environment: PaymentEnvironment,
  userId: string,
) {
  if (!(await purchaseReadiness(environment, userId))[rail]) {
    throw new Error("Checkout is not available in this environment. No new payment was started.");
  }
}

/** Only the verified session user can be checked by callers. */
export async function requireNoExistingPaidPlan(userId: string, environment: PaymentEnvironment) {
  const { data: cards, error } = await db
    .from("paddle_subscriptions")
    .select("status,current_period_end")
    .eq("user_id", userId)
    .eq("environment", environment);
  if (error || !cards)
    throw new Error("Could not verify your current plan. No payment was started.");
  if (cards.some((row) => hasRecurringCardSubscription(row.status, row.current_period_end))) {
    throw new Error("You already have a card subscription. Use Manage billing instead.");
  }
  if (environment === "sandbox") return;
  const { data: old, error: oldError } = await db
    .from("subscriptions")
    .select("plan,status,current_period_end")
    .eq("user_id", userId)
    .maybeSingle();
  if (oldError) throw new Error("Could not verify your current plan. No payment was started.");
  if (old && old.plan !== "free" && paidThrough(old.status, old.current_period_end)) {
    throw new Error(
      "You already have paid access. Wait until it ends before purchasing another plan.",
    );
  }
}
