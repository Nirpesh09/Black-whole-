// Pure payment-webhook verification — no imports, no I/O, no secrets.
//
// Single source of truth for the verification logic used by BOTH gateways.
// The Stripe edge function imports this file relatively (./payment-verify.ts)
// because Supabase edge functions are standalone Deno and cannot import
// from src/lib; the app imports the same code via the re-export in
// src/lib/payment-webhook-verify.ts. Keep the two in sync by never editing
// only one side — this file IS the implementation.
//
// Rules followed (official docs):
// - Stripe (docs.stripe.com — "Verify webhook signatures" / "Manage webhook
//   endpoints"): the Stripe-Signature header carries t=<unix seconds> and
//   one or more v1=<hex HMAC-SHA256 of "<t>.<raw body>" keyed with the
//   endpoint's whsec_ secret>. Verify against the RAW body before parsing,
//   reject when the timestamp is older than the 5-minute tolerance, compare
//   in constant time, and never use the unsigned debug metadata (secret /
//   destination / payload) for verification. Verify BEFORE checking whether
//   the event was already processed, and process each event.id exactly once.
// - Razorpay (razorpay.com/docs — webhooks): X-Razorpay-Signature is
//   HMAC-SHA256 (hex) over the RAW request body keyed with the webhook
//   secret set in the dashboard (not the API key secret), compared in
//   constant time, verified before parsing. Razorpay signs no timestamp, so
//   replay protection is the idempotency marker on the payment id.
// - Both: a verified signature proves the payload came from the gateway.
//   It does NOT prove the money moved for the thing claimed. So before
//   granting anything, the payment status, amount, currency and order
//   details are checked against the server-side catalogue / order record.
//   A client landing on /success (or a browser claiming success) grants
//   nothing on its own — only a verified gateway event or a server-side
//   fetch from the gateway does.
//
// Amounts below MUST stay in sync with:
// - supabase/functions/create-checkout/index.ts (SELECTABLE_PACKS,
//   CREDIT_PACK_AMOUNT, ULTRA_PACK_AMOUNT, PREMIUM_AMOUNT)
// - src/lib/credit-packs.ts (usdCents) and src/lib/razorpay.server.ts
//   (RAZORPAY_CATALOGUE, INR paise).
// A mismatch between the catalogue here and the checkout creator fails
// closed: the payment is ignored, never granted.

export const STRIPE_SIGNATURE_TOLERANCE_SECONDS = 300; // Stripe's default.

/** One-time Stripe packs: USD cents + credits granted. */
export const STRIPE_ONE_TIME_CATALOGUE = {
  credits: { amountCents: 500, credits: 150 },
  normal_2: { amountCents: 7, credits: 2 },
  normal_5: { amountCents: 17, credits: 5 },
  normal_10: { amountCents: 33, credits: 10 },
  fable_2: { amountCents: 200, credits: 2 },
  fable_5: { amountCents: 500, credits: 5 },
  fable_10: { amountCents: 1000, credits: 10 },
  ultra: { amountCents: 500, credits: 3 },
} as const;

export type StripeOneTimePack = keyof typeof STRIPE_ONE_TIME_CATALOGUE;

export function isStripeOneTimePack(value: unknown): value is StripeOneTimePack {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(STRIPE_ONE_TIME_CATALOGUE, value)
  );
}

/** Premium subscription, created with price_data in create-checkout. */
export const STRIPE_PREMIUM_AMOUNT_CENTS = 1400; // $14 / month.

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: string };

// ─── Constant-time helpers ────────────────────────────────────────────────

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/** Constant-time equality for equal-length buffers; false otherwise. */
function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const key = await subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// ─── Stripe signature verification ──────────────────────────────────────
// Stripe-Signature: t=<unix seconds>,v1=<hex>[,v1=<hex>...]
// Signed material: "<t>.<raw body>", HMAC-SHA256 keyed with the endpoint
// secret. Any entry other than t/v1 (e.g. the debug `secret`, `destination`,
// `payload` entries) is ignored — it is unsigned and must never authenticate.

export async function verifyStripeSignature(args: {
  rawBody: string;
  signatureHeader: string | null;
  secret: string | null | undefined;
  nowMs?: number;
  toleranceSeconds?: number;
}): Promise<VerifyResult> {
  const secret = args.secret ?? "";
  const header = args.signatureHeader ?? "";
  if (!secret) return { ok: false, reason: "missing-secret" };
  if (!header) return { ok: false, reason: "missing-signature" };

  let timestamp: number | null = null;
  const v1s: string[] = [];
  for (const part of header.split(",")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k === "t" && timestamp === null) {
      const n = Number(v);
      if (Number.isInteger(n)) timestamp = n;
    } else if (k === "v1" && v) {
      v1s.push(v);
    }
    // Every other key (v0, secret, destination, payload, …) is ignored.
  }
  if (timestamp === null) return { ok: false, reason: "missing-timestamp" };
  if (v1s.length === 0) return { ok: false, reason: "missing-v1" };

  const nowSeconds = Math.floor((args.nowMs ?? Date.now()) / 1000);
  const tolerance = args.toleranceSeconds ?? STRIPE_SIGNATURE_TOLERANCE_SECONDS;
  if (Math.abs(nowSeconds - timestamp) > tolerance) {
    return { ok: false, reason: "timestamp-out-of-tolerance" };
  }

  const expectedHex = await hmacSha256Hex(secret, `${timestamp}.${args.rawBody}`);
  if (expectedHex === null) return { ok: false, reason: "webcrypto-unavailable" };
  const expected = hexToBytes(expectedHex);
  if (!expected) return { ok: false, reason: "bad-expected-signature" };
  for (const v1 of v1s) {
    const candidate = hexToBytes(v1);
    if (candidate && timingSafeEqualBytes(expected, candidate)) return { ok: true };
  }
  return { ok: false, reason: "signature-mismatch" };
}

// ─── Stripe checkout-session verification ───────────────────────────────
// A signature-valid event is not a paid order. The session must be complete
// AND paid, in USD, for exactly the catalogue amount of the pack/plan in
// its server-set metadata, for a real user id. Anything else is ignored —
// never granted. `payment_status` is the field Stripe sets when the money
// actually moved; a browser landing on /success presents no such proof.

export type StripeCheckoutSessionInput = {
  id?: string;
  mode?: string;
  status?: string;
  payment_status?: string;
  amount_total?: number | null;
  currency?: string | null;
  customer?: string | null;
  subscription?: string | null;
  payment_intent?: string | null;
  metadata?: Record<string, string | null | undefined> | null;
};

export type StripeGrant =
  | {
      kind: "one-time";
      pack: StripeOneTimePack;
      userId: string;
      credits: number;
      amountCents: number;
    }
  | {
      kind: "subscription";
      plan: "pro" | "premium";
      userId: string;
      /** USD cents the session must total. null for pro: the price lives in
       *  Stripe (STRIPE_PRICE_ID) so the handler must verify amount_total
       *  against the retrieved subscription price instead. */
      expectedAmountCents: number | null;
    };

export function verifyStripeCheckoutSession(
  session: StripeCheckoutSessionInput,
): { ok: true; grant: StripeGrant } | { ok: false; reason: string } {
  if (!session.id) return { ok: false, reason: "missing-session-id" };
  // A session that is not complete has not finished checkout — e.g. the
  // buyer closed the tab, or the payment is still processing.
  if (session.status !== "complete") return { ok: false, reason: "session-not-complete" };
  // The money must actually have moved. checkout.session.completed can
  // arrive with payment_status "unpaid" for deferred methods; granting on
  // completion alone would give away paid access for free.
  if (session.payment_status !== "paid") return { ok: false, reason: "payment-not-paid" };
  if ((session.currency ?? "").toLowerCase() !== "usd") {
    return { ok: false, reason: "currency-mismatch" };
  }
  const userId = session.metadata?.supabase_user_id ?? "";
  if (!userId) return { ok: false, reason: "missing-user" };

  if (session.mode === "payment") {
    const pack = session.metadata?.pack ?? "";
    if (!isStripeOneTimePack(pack)) return { ok: false, reason: "unknown-pack" };
    const entry = STRIPE_ONE_TIME_CATALOGUE[pack];
    const credits = Number(session.metadata?.credits ?? "");
    if (!Number.isInteger(credits) || credits <= 0 || credits !== entry.credits) {
      return { ok: false, reason: "credits-mismatch" };
    }
    if (session.amount_total !== entry.amountCents) {
      return { ok: false, reason: "amount-mismatch" };
    }
    return {
      ok: true,
      grant: { kind: "one-time", pack, userId, credits: entry.credits, amountCents: entry.amountCents },
    };
  }

  if (session.mode === "subscription") {
    const plan = session.metadata?.plan ?? "";
    if (plan !== "pro" && plan !== "premium") return { ok: false, reason: "unknown-plan" };
    if (!session.subscription) return { ok: false, reason: "missing-subscription" };
    if (plan === "premium" && session.amount_total !== STRIPE_PREMIUM_AMOUNT_CENTS) {
      return { ok: false, reason: "amount-mismatch" };
    }
    return {
      ok: true,
      grant: {
        kind: "subscription",
        plan,
        userId,
        expectedAmountCents: plan === "premium" ? STRIPE_PREMIUM_AMOUNT_CENTS : null,
      },
    };
  }

  return { ok: false, reason: "unknown-mode" };
}

// ─── Razorpay captured-payment verification ──────────────────────────────
// The webhook payload is HMAC-authenticated, but the target/user are read
// back from the ORDER record Razorpay holds (created server-side by
// /api/razorpay-order), never from the payload's notes alone, and the
// payment itself is fetched back from Razorpay. The payment must be
// captured, in INR, for exactly the catalogue amount of the target on the
// order, and must belong to that order.

export type RazorpayPaymentInput = {
  id?: string;
  order_id?: string | null;
  amount?: number | null;
  currency?: string | null;
  status?: string | null;
  refund_status?: string | null;
  amount_refunded?: number | null;
};

export type RazorpayOrderInput = {
  id?: string;
  amount?: number | null;
  currency?: string | null;
  notes?: Record<string, unknown> | null;
} | null;

export function verifyRazorpayCapturedPayment(args: {
  payment: RazorpayPaymentInput;
  order: RazorpayOrderInput;
  expectedAmountPaise: number;
}): { ok: true; userId: string; target: string } | { ok: false; reason: string } {
  const { payment, order } = args;
  if (!order || !order.id) return { ok: false, reason: "order-not-found" };
  if (!payment.id) return { ok: false, reason: "missing-payment-id" };
  if (payment.status !== "captured") return { ok: false, reason: "payment-not-captured" };
  if (payment.amount !== args.expectedAmountPaise) {
    return { ok: false, reason: "amount-mismatch" };
  }
  if ((payment.currency ?? "").toUpperCase() !== "INR") {
    return { ok: false, reason: "currency-mismatch" };
  }
  if (order.amount !== args.expectedAmountPaise) {
    return { ok: false, reason: "order-amount-mismatch" };
  }
  if ((order.currency ?? "").toUpperCase() !== "INR") {
    return { ok: false, reason: "currency-mismatch" };
  }
  if (payment.order_id !== order.id) return { ok: false, reason: "payment-order-mismatch" };
  // The order is the server-side record of what was bought and by whom.
  const target = order.notes?.["target"];
  const userId = order.notes?.["user_id"];
  if (typeof target !== "string" || !target) return { ok: false, reason: "order-missing-target" };
  if (typeof userId !== "string" || !userId) return { ok: false, reason: "order-missing-user" };
  return { ok: true, userId, target };
}

// ─── Razorpay refund verification ─────────────────────────────────────────
// Razorpay: a payment moves to `refunded` only when the ENTIRE amount is
// refunded; a partial refund leaves the payment `captured` with
// refund_status `partial` and amount_refunded > 0. A payment.refunded
// webhook fires for both, so revoking on the event alone would take away a
// purchase a customer only partly refunded. Only a fully-refunded payment
// (status `refunded`) may be revoked; partial refunds are for a human.

export function verifyRazorpayRefund(args: {
  payment: RazorpayPaymentInput;
}):
  | { ok: true; refund: "full" }
  | { ok: false; reason: "partial-refund" | "not-refunded" | "missing-payment-id" } {
  const { payment } = args;
  if (!payment.id) return { ok: false, reason: "missing-payment-id" };
  if (payment.status === "refunded") return { ok: true, refund: "full" };
  if (
    payment.status === "captured" &&
    (payment.refund_status === "partial" || (payment.amount_refunded ?? 0) > 0)
  ) {
    return { ok: false, reason: "partial-refund" };
  }
  return { ok: false, reason: "not-refunded" };
}

// ─── Processed-event idempotency (in-memory, for tests / single-flight) ──
// Production handlers claim event ids in a durable table (Stripe:
// stripe_processed_events; Razorpay: credit_ledger.payment_id via the
// atomic fulfil RPC). This class is the same claim/release semantics in
// memory, so the duplicate-delivery behaviour is unit-testable without a
// database. claim() returns true only the first time an id is seen.

export class MemoryProcessedEventStore {
  private seen = new Set<string>();

  claim(eventId: string): boolean {
    if (this.seen.has(eventId)) return false;
    this.seen.add(eventId);
    return true;
  }

  release(eventId: string): void {
    this.seen.delete(eventId);
  }

  has(eventId: string): boolean {
    return this.seen.has(eventId);
  }

  get size(): number {
    return this.seen.size;
  }
}

// ─── Live-mode guard ──────────────────────────────────────────────────────
// A test-mode event (livemode false) carries no real money and must never
// fulfil a production account — the same rule Razorpay enforces by refusing
// test keys in production. Test deployments opt in explicitly.

export function shouldIgnoreNonLiveStripeEvent(args: {
  livemode: boolean | undefined;
  allowTestEvents: boolean;
}): boolean {
  return args.livemode === false && !args.allowTestEvents;
}
