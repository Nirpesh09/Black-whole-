/** Public payment identities. INR minor units match the provider catalog. */
export const PAYMENT_PRODUCTS = {
  pro: { priceId: "pro_monthly", amount: 79900, label: "Pro", kind: "plan", credits: 300 },
  premium: {
    priceId: "premium_monthly",
    amount: 149900,
    label: "Premium",
    kind: "plan",
    credits: 1000,
  },
  credit_pack: {
    priceId: "build_credits_300_once",
    amount: 29900,
    label: "300 build credits",
    kind: "normal",
    credits: 300,
  },
  fable_2: {
    priceId: "fable_credits_2_once",
    amount: 18000,
    label: "2 Fable credits",
    kind: "fable",
    credits: 2,
  },
  fable_5: {
    priceId: "fable_credits_5_once",
    amount: 45000,
    label: "5 Fable credits",
    kind: "fable",
    credits: 5,
  },
  fable_10: {
    priceId: "fable_credits_10_once",
    amount: 90000,
    label: "10 Fable credits",
    kind: "fable",
    credits: 10,
  },
} as const;
export type PaymentTarget = keyof typeof PAYMENT_PRODUCTS;
export function isPaymentTarget(value: string): value is PaymentTarget {
  return Object.hasOwn(PAYMENT_PRODUCTS, value);
}
export function targetForPrice(priceId: string): PaymentTarget | null {
  return (
    (Object.keys(PAYMENT_PRODUCTS) as PaymentTarget[]).find(
      (key) => PAYMENT_PRODUCTS[key].priceId === priceId,
    ) ?? null
  );
}
export function planChangeMode(
  from: string,
  to: "pro" | "premium",
): "do_not_bill" | "prorated_immediately" {
  if (from === to) throw new Error("You already have this plan.");
  return from === "premium" && to === "pro" ? "do_not_bill" : "prorated_immediately";
}
export function paidThrough(status: string, end: string | null, now = Date.now()) {
  return (
    ["active", "trialing", "past_due", "canceled"].includes(status) &&
    (end ? Date.parse(end) > now : status !== "canceled")
  );
}
