import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getPaddleClient, gatewayFetch, type PaddleEnv } from "./paddle.server";
import { PAYMENT_PRODUCTS, targetForPrice, paidThrough, type PaymentTarget } from "./payment-catalog";

// Owner-managed schema is intentionally separate from the existing one-row
// subscriptions table. Only live events project into that billing snapshot.
export interface PaymentSubscription {
  id: string; user_id: string; environment: PaddleEnv; customer_id: string;
  price_id: string; plan: string; status: string; current_period_end: string | null;
  cancel_at_period_end: boolean; retained_plan: string | null; retained_until: string | null;
}
export const paymentDb = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
export async function requirePaymentSchema() {
  const { error } = await paymentDb.from("paddle_subscriptions").select("id").limit(0);
  if (error) throw new Error("Card checkout is not ready yet. The payment setup must be applied to the owner's database before any charge.");
}
export async function readPaymentSubscription(userId: string, env: PaddleEnv) {
  const { data, error } = await paymentDb.from("paddle_subscriptions").select("*")
    .eq("user_id", userId).eq("environment", env).order("updated_at", { ascending: false }).limit(10);
  if (error) throw new Error("Could not read billing. Please try again.");
  const rows = (data ?? []) as PaymentSubscription[];
  return rows.find((row) => paidThrough(row.status, row.current_period_end)) ?? null;
}
export async function resolvePrice(env: PaddleEnv, target: PaymentTarget) {
  const response = await gatewayFetch(env, `/prices?external_id=${PAYMENT_PRODUCTS[target].priceId}&status=active`);
  if (!response.ok) throw new Error("Could not load the price. Please try again.");
  const body = await response.json() as { data?: { id: string; unit_price: { amount: string; currency_code: string } }[] };
  const price = body.data?.[0];
  if (!price || Number(price.unit_price.amount) !== PAYMENT_PRODUCTS[target].amount || price.unit_price.currency_code !== "INR") {
    throw new Error("The checkout price does not match the listed price. No payment was started.");
  }
  return price.id;
}
const userIdSchema = z.string().uuid();
/** One verified event, one atomic DB operation. Errors return non-2xx for retry. */
export async function processPaymentEvent(event: { eventId: string; eventType: string; occurredAt: string; data: unknown }, env: PaddleEnv) {
  const base = z.object({ customData: z.object({ userId: userIdSchema }).passthrough(), id: z.string(), customerId: z.string() }).passthrough();
  if (event.eventType.startsWith("subscription.")) {
    const parsed = base.extend({ status: z.string() }).parse(event.data);
    // Fetch current authoritative state; an old retry never regresses a newer state.
    const sub = await getPaddleClient(env).subscriptions.get(parsed.id);
    if (sub.customData?.["userId"] !== parsed.customData.userId) throw new Error("Subscription identity mismatch");
    const priceId = sub.items[0]?.price.importMeta?.externalId;
    const target = priceId ? targetForPrice(priceId) : null;
    if (target !== "pro" && target !== "premium") throw new Error("Unknown subscription product");
    const { error } = await paymentDb.rpc("bw_apply_paddle_event", {
      p_event_id: event.eventId, p_environment: env, p_user_id: parsed.customData.userId,
      p_kind: "subscription", p_target: target, p_object_id: sub.id,
      p_customer_id: sub.customerId, p_status: sub.status,
      p_period_end: sub.currentBillingPeriod?.endsAt ?? null,
      p_price_id: priceId, p_cancel: sub.scheduledChange?.action === "cancel",
      p_occurred_at: sub.updatedAt,
    });
    if (error) throw new Error(`Payment storage failed: ${error.message}`);
  } else if (event.eventType === "transaction.completed") {
    const parsed = base.parse(event.data);
    const tx = await getPaddleClient(env).transactions.get(parsed.id);
    if (tx.status !== "completed" || tx.customData?.["userId"] !== parsed.customData.userId) throw new Error("Transaction identity or status mismatch");
    if (tx.subscriptionId) return; // Monthly allowance is handled by the existing plan resolver, not a top-up.
    if (tx.items.length !== 1 || tx.items[0]?.quantity !== 1) throw new Error("Unexpected items");
    const price = tx.items[0]?.price;
    const target = price?.importMeta?.externalId ? targetForPrice(price.importMeta.externalId) : null;
    if (!target || PAYMENT_PRODUCTS[target].kind === "plan" || Number(price?.unitPrice.amount) !== PAYMENT_PRODUCTS[target].amount || tx.currencyCode !== "INR") throw new Error("Unknown or mismatched top-up");
    const { error } = await paymentDb.rpc("bw_apply_paddle_event", {
      p_event_id: event.eventId, p_environment: env, p_user_id: parsed.customData.userId,
      p_kind: "topup", p_target: target, p_object_id: tx.id,
      p_customer_id: tx.customerId, p_status: tx.status, p_period_end: null,
      p_price_id: price?.importMeta?.externalId, p_cancel: false, p_occurred_at: tx.updatedAt,
    });
    if (error) throw new Error(`Payment storage failed: ${error.message}`);
  }
}
