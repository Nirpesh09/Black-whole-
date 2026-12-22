export type PaymentEnvironment = "sandbox" | "live";
export type PaymentRail = "card" | "upi";

export type PaymentSchemaState = {
  paddle_schema: boolean;
  razorpay_schema: boolean;
  live_ready: boolean;
  paddle_sandbox_ready: boolean;
  razorpay_sandbox_ready: boolean;
};

export const unavailablePaymentSchema: PaymentSchemaState = {
  paddle_schema: false,
  razorpay_schema: false,
  live_ready: false,
  paddle_sandbox_ready: false,
  razorpay_sandbox_ready: false,
};

/** Missing, malformed or non-boolean RPC fields never authorize a purchase. */
export function parsePaymentSchema(value: unknown): PaymentSchemaState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return unavailablePaymentSchema;
  const raw = value as Record<string, unknown>;
  return {
    paddle_schema: raw.paddle_schema === true,
    razorpay_schema: raw.razorpay_schema === true,
    live_ready: raw.live_ready === true,
    paddle_sandbox_ready: raw.paddle_sandbox_ready === true,
    razorpay_sandbox_ready: raw.razorpay_sandbox_ready === true,
  };
}

/**
 * Independent application release gate. A database flag alone must not enable
 * live purchases: cross-rail atomic purchase reservation and authoritative
 * provider transaction/account binding still need a verified implementation.
 * Razorpay sandbox fulfillment is also intentionally unsupported.
 */
export function evaluatePurchaseReadiness(input: {
  environment: PaymentEnvironment;
  schema: PaymentSchemaState;
  sandboxOwner: boolean;
  sandboxConfigured: boolean;
}): { card: boolean; upi: boolean } {
  if (input.environment === "live") {
    const liveCheckoutBindingVerified = false;
    const live = input.schema.live_ready && liveCheckoutBindingVerified;
    return { card: live && input.schema.paddle_schema, upi: live && input.schema.razorpay_schema };
  }
  return {
    card:
      input.schema.paddle_schema &&
      input.schema.paddle_sandbox_ready &&
      input.sandboxOwner &&
      input.sandboxConfigured,
    upi: false,
  };
}

export function hasRecurringCardSubscription(
  status: string,
  end: string | null,
  now = Date.now(),
): boolean {
  return (
    ["active", "trialing", "past_due", "paused"].includes(status) ||
    (status === "canceled" && !!end && Date.parse(end) > now)
  );
}
