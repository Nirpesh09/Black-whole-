// Razorpay — UPI, cards, netbanking and wallets for India.
//
// Why Razorpay: UPI is the default payment rail in India and Razorpay is the
// one gateway that covers UPI + cards + netbanking in a single hosted checkout
// with server-verified signatures. Nothing here trusts the browser: the order
// is created server-side, the returned signature is verified against a hash
// only the server can produce, and the webhook is verified independently so a
// closed tab never loses a purchase.
//
// Prices are decided ONLY here, from RAZORPAY_CATALOGUE. The HMAC signature
// binds only order_id|payment_id — never an amount or a target — so both
// fulfilment paths (verify callback and webhook) fetch the order/payment
// back from Razorpay server-side and fulfil ONLY the target/amount actually
// paid. A client-chosen `target` is never trusted (audit 7.1, 7.2).
//
// Fulfilment is atomic: marker + grant happen in ONE Postgres transaction
// inside bw_fulfil_razorpay_payment (migration
// 20261115000001_razorpay_atomic_fulfilment.sql), guarded by a unique index
// on credit_ledger.payment_id, so concurrent verify + webhook deliveries
// can never double-grant (audit 6.6, 5.6, 7.5). If the grant fails, the
// payment is queued in payment_reconciliation for retry — never silently
// lost, never half-granted.
//
// Keys (server only, never in the client bundle):
//   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET
// Prices are INR paise and can be overridden per environment:
//   RAZORPAY_PRICE_PRO, RAZORPAY_PRICE_PREMIUM, RAZORPAY_PRICE_CREDIT_PACK

import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { CREDIT_PACKS, type CreditPackId } from "@/lib/credit-packs";
import { checkoutPlanAmount } from "@/lib/razorpay-pricing.server";

declare const process: { env: Record<string, string | undefined> };

// The bw_* functions arrive with migration 20261115000001 and are not in
// the generated Supabase types yet, so RPC calls go through this alias.
const rpc = supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (
  fn: string,
  args: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string } | null }>;

// Tables created by that same migration (payment_events,
// payment_reconciliation, payment_refunds) are not in the generated
// Database types yet either. Access them through this narrow untyped alias
// — regenerate the types and drop the alias once they are in.
interface UntypedQueryBuilder {
  eq(col: string, value: unknown): UntypedQueryBuilder;
  in(col: string, values: unknown[]): UntypedQueryBuilder;
  order(col: string, opts?: { ascending?: boolean }): UntypedQueryBuilder;
  limit(n: number): UntypedQueryBuilder;
  maybeSingle(): Promise<{ data: unknown; error: { message: string } | null }>;
  then<TResult1 = { data: unknown; error: { message: string } | null }>(
    onfulfilled: (value: {
      data: unknown;
      error: { message: string } | null;
    }) => TResult1 | PromiseLike<TResult1>,
  ): Promise<TResult1>;
}
interface UntypedTable {
  insert(
    values: Record<string, unknown>,
  ): Promise<{ data: unknown; error: { message: string } | null }>;
  update(values: Record<string, unknown>): UntypedQueryBuilder;
  select(cols: string): UntypedQueryBuilder;
}
const adminTables = supabaseAdmin as unknown as {
  from(table: string): UntypedTable;
};

export type CheckoutTarget = "pro" | "premium" | "credit_pack" | CreditPackId;

/**
 * Target → INR paise, membership months, and credits granted.
 * `kind` marks what the purchase grants: a plan ("pro"/"premium"), build
 * credits ("normal"), or Fable dollars ("fable"). `fableUsd` is whole
 * dollars of Fable use for fable packs. Amounts for the selectable packs
 * come from credit-packs.ts (single source of truth) — Normal at ₹1 per
 * build credit (the live credit_pack rate, ₹299 for 300), Fable at ₹90
 * per $1 of Fable use.
 */
export const RAZORPAY_CATALOGUE: Record<
  CheckoutTarget,
  {
    label: string;
    amount: number;
    months: number;
    credits: number;
    kind?: "plan" | "normal" | "fable";
    fableUsd?: number;
  }
> = {
  pro: {
    label: "Black Whole Pro",
    amount: checkoutPlanAmount("pro"), // ₹799
    months: 1,
    credits: 300,
    kind: "plan",
  },
  premium: {
    label: "Black Whole Premium",
    amount: checkoutPlanAmount("premium"), // ₹1,499
    months: 1,
    credits: 1_000,
    kind: "plan",
  },
  credit_pack: {
    label: "Build credits top-up",
    amount: Number(process.env["RAZORPAY_PRICE_CREDIT_PACK"] ?? 29_900), // ₹299
    months: 0,
    credits: 300,
    kind: "normal",
  },
  normal_2: {
    label: "2 Normal credits",
    amount: CREDIT_PACKS.normal_2.inrPaise,
    months: 0,
    credits: 2,
    kind: "normal",
  },
  normal_5: {
    label: "5 Normal credits",
    amount: CREDIT_PACKS.normal_5.inrPaise,
    months: 0,
    credits: 5,
    kind: "normal",
  },
  normal_10: {
    label: "10 Normal credits",
    amount: CREDIT_PACKS.normal_10.inrPaise,
    months: 0,
    credits: 10,
    kind: "normal",
  },
  fable_2: {
    label: "2 Fable credits",
    amount: CREDIT_PACKS.fable_2.inrPaise,
    months: 0,
    credits: 2,
    kind: "fable",
    fableUsd: 2,
  },
  fable_5: {
    label: "5 Fable credits",
    amount: CREDIT_PACKS.fable_5.inrPaise,
    months: 0,
    credits: 5,
    kind: "fable",
    fableUsd: 5,
  },
  fable_10: {
    label: "10 Fable credits",
    amount: CREDIT_PACKS.fable_10.inrPaise,
    months: 0,
    credits: 10,
    kind: "fable",
    fableUsd: 10,
  },
};

/** True when the value is a catalogue target (never trust a client string). */
export function isCheckoutTarget(value: unknown): value is CheckoutTarget {
  return (
    typeof value === "string" && Object.prototype.hasOwnProperty.call(RAZORPAY_CATALOGUE, value)
  );
}

export function razorpayConfigured(): boolean {
  return !!(process.env["RAZORPAY_KEY_ID"] && process.env["RAZORPAY_KEY_SECRET"]);
}

/**
 * Which Razorpay mode the deployment is pointed at.
 *
 * Test keys in a production build are a money bug with a fraud edge: a test
 * payment verifies against the same test secret, so fulfilment would grant real
 * credits for money that never moved. Both payment routes refuse instead.
 */
export function razorpayKeyMode(): "live" | "test" | "unknown" {
  const id = process.env["RAZORPAY_KEY_ID"] ?? "";
  if (id.startsWith("rzp_live_")) return "live";
  if (id.startsWith("rzp_test_")) return "test";
  return "unknown";
}

/**
 * True when this deployment must refuse to fulfil. Test keys in every environment
 * are refused, and so is an unrecognised ("unknown") key mode:
 * a key that is neither live nor test must never grant real access (audit
 * 7.4). Unconfigured deployments are refused earlier by razorpayConfigured.
 */
export function razorpayRefusesTestKeys(): boolean {
  const mode = razorpayKeyMode();
  return mode !== "live";
}

export function razorpayKeyId(): string | null {
  return razorpayConfigured() ? (process.env["RAZORPAY_KEY_ID"] ?? null) : null;
}

function authHeader(): string {
  const id = process.env["RAZORPAY_KEY_ID"] ?? "";
  const secret = process.env["RAZORPAY_KEY_SECRET"] ?? "";
  return `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;
}

/** Real Razorpay order. Receipt doubles as our idempotency anchor. */
export async function createRazorpayOrder(args: {
  target: CheckoutTarget;
  userId: string;
  receipt: string;
  environment: "sandbox" | "live";
}): Promise<{ orderId: string; amount: number; currency: string; keyId: string }> {
  const { requirePurchaseReady, requireNoExistingPaidPlan } =
    await import("./payment-readiness.server");
  await requirePurchaseReady("upi", args.environment, args.userId);
  if (razorpayRefusesTestKeys()) throw new Error("Razorpay live credentials are unavailable.");
  if (args.target === "pro" || args.target === "premium")
    await requireNoExistingPaidPlan(args.userId, args.environment);
  const entry = RAZORPAY_CATALOGUE[args.target];
  if (!entry) throw new Error("Unknown checkout target");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { Authorization: authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: entry.amount,
      currency: "INR",
      receipt: args.receipt,
      // The order notes are the server-side record of what was bought:
      // verify and webhook both read the target back from here (or from
      // the fetched order), never from the browser.
      notes: { target: args.target, user_id: args.userId, label: entry.label },
      payment_capture: 1,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Razorpay order failed (${res.status}): ${text.slice(0, 200)}`);
  }
  const json = (await res.json()) as { id: string; amount: number; currency: string };
  return {
    orderId: json.id,
    amount: json.amount,
    currency: json.currency ?? "INR",
    keyId: process.env["RAZORPAY_KEY_ID"] ?? "",
  };
}

function safeEqualHex(expected: string, received: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(received, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Checkout handler signature: HMAC_SHA256(order_id|payment_id, key_secret). */
export function verifyPaymentSignature(args: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const secret = process.env["RAZORPAY_KEY_SECRET"];
  if (!secret) return false;
  const expected = createHmac("sha256", secret)
    .update(`${args.orderId}|${args.paymentId}`)
    .digest("hex");
  return safeEqualHex(expected, args.signature);
}

/** Webhook signature: HMAC_SHA256(raw body, webhook secret). */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env["RAZORPAY_WEBHOOK_SECRET"];
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}

// ─── Server-side payment verification (audit 7.1, 7.2) ─────────────────────
// The checkout HMAC binds only order_id|payment_id. Amount, target and
// capture status are established here, by asking Razorpay directly with
// the server key — never from the browser, and never from the webhook
// payload alone.

type RazorpayOrderEntity = {
  id: string;
  amount: number;
  currency: string;
  status: string;
  notes?: Record<string, unknown>;
};

type RazorpayPaymentEntity = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  notes?: Record<string, unknown>;
  // Refund state (Razorpay payments entity): `refund_status` is null /
  // "partial" / "full" and `amount_refunded` is the refunded subunits.
  // A payment moves to status "refunded" only on a FULL refund; a partial
  // refund leaves it "captured". The webhook's refund branch reads these.
  refund_status?: string | null;
  amount_refunded?: number | null;
};

async function razorpayGet<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`https://api.razorpay.com/v1${path}`, {
      headers: { Authorization: authHeader() },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error("[razorpay] api fetch failed", { path, status: res.status });
      return null;
    }
    return (await res.json()) as T;
  } catch (e) {
    console.error("[razorpay] api fetch threw", {
      path,
      error: e instanceof Error ? e.message : "unknown",
    });
    return null;
  }
}

export async function fetchRazorpayDispute(id: string) {
  if (!/^disp_[A-Za-z0-9]+$/.test(id)) return null;
  return razorpayGet<{id:string;payment_id:string;status:string;amount_deducted:number;currency:string}>(`/disputes/${id}`);
}

/** Fetch a Razorpay order by id, server-side. Null on any failure. */
export async function fetchRazorpayOrder(orderId: string): Promise<RazorpayOrderEntity | null> {
  return razorpayGet<RazorpayOrderEntity>(`/orders/${encodeURIComponent(orderId)}`);
}

/** Fetch a Razorpay payment by id, server-side. Null on any failure. */
export async function fetchRazorpayPayment(
  paymentId: string,
): Promise<RazorpayPaymentEntity | null> {
  return razorpayGet<RazorpayPaymentEntity>(`/payments/${encodeURIComponent(paymentId)}`);
}

export type VerifiedPayment =
  | { ok: true; target: CheckoutTarget; amount: number }
  | { ok: false; reason: string };

/**
 * Confirm a checkout callback against Razorpay itself: the order must
 * belong to the calling user, the payment must be captured, its amount
 * must equal the catalogue price of the target recorded on the order, and
 * the payment must belong to that order. Returns the server-verified
 * target — the caller's claimed target is never used.
 */
export async function verifyPaidOrder(args: {
  orderId: string;
  paymentId: string;
  userId: string;
}): Promise<VerifiedPayment> {
  const order = await fetchRazorpayOrder(args.orderId);
  if (!order) return { ok: false, reason: "order-not-found" };
  const notes = order.notes ?? {};
  if (notes["user_id"] !== args.userId) {
    console.error("[razorpay] order user mismatch", {
      orderId: args.orderId,
      paymentId: args.paymentId,
    });
    return { ok: false, reason: "order-user-mismatch" };
  }
  const target = notes["target"];
  if (!isCheckoutTarget(target)) {
    console.error("[razorpay] order has no known target", {
      orderId: args.orderId,
      paymentId: args.paymentId,
    });
    return { ok: false, reason: "unknown-target" };
  }
  const entry = RAZORPAY_CATALOGUE[target];
  const payment = await fetchRazorpayPayment(args.paymentId);
  if (!payment) return { ok: false, reason: "payment-not-found" };
  if (payment.order_id !== args.orderId) {
    console.error("[razorpay] payment belongs to a different order", {
      orderId: args.orderId,
      paymentId: args.paymentId,
    });
    return { ok: false, reason: "payment-order-mismatch" };
  }
  if (payment.status !== "captured") {
    console.error("[razorpay] payment not captured", {
      orderId: args.orderId,
      paymentId: args.paymentId,
      status: payment.status,
    });
    return { ok: false, reason: "payment-not-captured" };
  }
  if (
    payment.amount !== entry.amount ||
    order.amount !== entry.amount ||
    payment.currency !== "INR"
  ) {
    console.error("[razorpay] paid amount differs from catalogue", {
      orderId: args.orderId,
      paymentId: args.paymentId,
      target,
    });
    return { ok: false, reason: "amount-mismatch" };
  }
  return { ok: true, target, amount: entry.amount };
}

// ─── Payment-event log (audit 10.5) ─────────────────────────────────────────
// Every webhook event and every verify outcome lands in payment_events:
// event type, payment/order ids, user, target, amount, outcome. Never the
// webhook secret, the signature value, or card/bank details. Best-effort:
// logging must never break fulfilment.

export async function logPaymentEvent(args: {
  event: string;
  paymentId?: string | null;
  orderId?: string | null;
  userId?: string | null;
  target?: string | null;
  amountPaise?: number | null;
  outcome: string;
  error?: string | null;
}): Promise<void> {
  try {
    const { error } = await adminTables.from("payment_events").insert({
      provider: "razorpay",
      event: args.event,
      payment_id: args.paymentId ?? null,
      order_id: args.orderId ?? null,
      user_id: args.userId ?? null,
      target: args.target ?? null,
      amount_paise: args.amountPaise ?? null,
      outcome: args.outcome,
      error: args.error ? String(args.error).slice(0, 240) : null,
    });
    if (error) console.error("[razorpay] payment_events insert failed", error.message);
  } catch (e) {
    console.error(
      "[razorpay] payment_events insert threw",
      e instanceof Error ? e.message : "unknown",
    );
  }
}

/** Recover who paid for a payment id from an earlier fulfilment log row. */
export async function findPaidTarget(
  paymentId: string,
): Promise<{ userId: string; target: CheckoutTarget; amountPaise: number | null } | null> {
  try {
    const { data } = await adminTables
      .from("payment_events")
      .select("user_id, target, amount_paise")
      .eq("payment_id", paymentId)
      .in("outcome", ["granted", "already-fulfilled"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const row = data as {
      user_id?: string | null;
      target?: string | null;
      amount_paise?: number | null;
    } | null;
    if (!row?.user_id || !isCheckoutTarget(row.target)) return null;
    return {
      userId: row.user_id,
      target: row.target,
      amountPaise: row.amount_paise ?? null,
    };
  } catch {
    return null;
  }
}

// ─── Fulfilment (audit 5.6, 6.6, 7.5) ───────────────────────────────────────
// Atomic: one RPC writes the idempotency marker AND the grant in a single
// transaction. A concurrent duplicate hits the unique index on
// credit_ledger.payment_id and gets "already-fulfilled"; a failed grant
// rolls the marker back too, so the payment is never stuck in the old
// "marker written, grant failed, retry refused" state — instead it is
// queued in payment_reconciliation for retry.

async function queueFailedFulfilment(args: {
  userId: string;
  target: CheckoutTarget;
  paymentId: string;
  amount: number | null;
  reason: string;
}): Promise<void> {
  try {
    const { data: existing } = await adminTables
      .from("payment_reconciliation")
      .select("attempts")
      .eq("payment_id", args.paymentId)
      .maybeSingle();
    const attempts = ((existing as { attempts?: number } | null)?.attempts ?? 0) + 1;
    if (existing) {
      await adminTables
        .from("payment_reconciliation")
        .update({
          status: "pending",
          attempts,
          last_error: args.reason.slice(0, 240),
          updated_at: new Date().toISOString(),
        })
        .eq("payment_id", args.paymentId);
    } else {
      await adminTables.from("payment_reconciliation").insert({
        payment_id: args.paymentId,
        user_id: args.userId,
        target: args.target,
        amount_paise: args.amount,
        status: "pending",
        attempts,
        last_error: args.reason.slice(0, 240),
      });
    }
  } catch (e) {
    console.error(
      "[razorpay] reconciliation queue write failed",
      e instanceof Error ? e.message : "unknown",
    );
  }
}

/**
 * Grants what was paid for. Idempotent and atomic via
 * bw_fulfil_razorpay_payment. The amount is checked against the catalogue
 * here as defence in depth — callers must already have verified it
 * server-side (verifyPaidOrder / webhook fetch); a mismatch refuses the
 * grant instead of fulfilling the wrong thing.
 */
export async function fulfilRazorpayPayment(args: {
  userId: string;
  target: CheckoutTarget;
  paymentId: string;
  amount: number | null;
}): Promise<{ granted: boolean; reason: string }> {
  if (razorpayRefusesTestKeys()) return { granted: false, reason: "non-live-credentials" };
  const entry = RAZORPAY_CATALOGUE[args.target];
  if (!entry) return { granted: false, reason: "unknown-target" };
  if (args.amount !== null && args.amount !== entry.amount) {
    console.error("[razorpay] fulfil refused: amount mismatch", {
      paymentId: args.paymentId,
      target: args.target,
    });
    return { granted: false, reason: "amount-mismatch" };
  }

  const kind = entry.kind ?? "plan";
  const { data, error } = await rpc("bw_fulfil_razorpay_payment", {
    p_user_id: args.userId,
    p_target: args.target,
    p_payment_id: args.paymentId,
    p_amount_paise: entry.amount,
    p_credits: entry.credits,
    p_kind: kind,
    p_fable_microcents: (entry.fableUsd ?? 0) * 1_000_000,
    p_months: entry.months,
    p_reason: `[razorpay] ${args.paymentId} fulfilled ${args.target} · ₹${(entry.amount / 100).toFixed(2)}`,
  });
  if (error) {
    console.error("[razorpay] fulfil rpc failed", {
      paymentId: args.paymentId,
      target: args.target,
      error: error.message,
    });
    await queueFailedFulfilment({
      userId: args.userId,
      target: args.target,
      paymentId: args.paymentId,
      amount: entry.amount,
      reason: "fulfil-rpc-failed",
    });
    return { granted: false, reason: "fulfilment-failed" };
  }
  const outcome = typeof data === "string" ? data : "";
  if (outcome === "already-fulfilled") {
    return { granted: false, reason: "already-fulfilled" };
  }
  if (outcome !== "granted") {
    console.error("[razorpay] fulfil rpc unexpected outcome", {
      paymentId: args.paymentId,
      target: args.target,
      outcome,
    });
    await queueFailedFulfilment({
      userId: args.userId,
      target: args.target,
      paymentId: args.paymentId,
      amount: entry.amount,
      reason: "fulfil-unexpected-outcome",
    });
    return { granted: false, reason: "fulfilment-failed" };
  }
  return {
    granted: true,
    reason:
      kind === "normal" ? "credit-pack" : kind === "fable" ? "fable-credit" : `plan:${args.target}`,
  };
}

/**
 * Retry queued failed fulfilments (payment_reconciliation, status pending).
 * Run after the fulfilment migration is applied, or on a schedule. A
 * payment whose stored amount no longer matches the catalogue is marked
 * failed, never granted — a human reconciles those.
 */
export async function retryFailedRazorpayFulfilments(): Promise<{
  retried: number;
  granted: number;
  stillPending: number;
}> {
  const result = { retried: 0, granted: 0, stillPending: 0 };
  try {
    const { data, error } = await adminTables
      .from("payment_reconciliation")
      .select("payment_id, user_id, target, amount_paise")
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(50);
    if (error) {
      console.error("[razorpay] reconciliation read failed", error.message);
      return result;
    }
    const rows = (data ?? []) as {
      payment_id: string;
      user_id: string;
      target: string;
      amount_paise: number | null;
    }[];
    for (const row of rows) {
      result.retried += 1;
      const entry = isCheckoutTarget(row.target) ? RAZORPAY_CATALOGUE[row.target] : undefined;
      if (!entry || row.amount_paise !== entry.amount) {
        await adminTables
          .from("payment_reconciliation")
          .update({
            status: "failed",
            last_error: "amount-mismatch",
            updated_at: new Date().toISOString(),
          })
          .eq("payment_id", row.payment_id);
        result.stillPending += 1;
        continue;
      }
      // Old reconciliation rows may predate strict environment isolation.
      // Require the payment and order to exist under the current LIVE key before
      // considering them for a real grant; never trust a stored test-mode row.
      if (razorpayRefusesTestKeys()) {
        result.stillPending += 1;
        continue;
      }
      const livePayment = await fetchRazorpayPayment(row.payment_id);
      if (!livePayment?.order_id) {
        result.stillPending += 1;
        continue;
      }
      const verified = await verifyPaidOrder({
        orderId: livePayment.order_id,
        paymentId: row.payment_id,
        userId: row.user_id,
      });
      if (!verified.ok || verified.target !== row.target || verified.amount !== row.amount_paise) {
        result.stillPending += 1;
        continue;
      }
      const fulfil = await fulfilRazorpayPayment({
        userId: row.user_id,
        target: row.target as CheckoutTarget,
        paymentId: row.payment_id,
        amount: row.amount_paise,
      });
      if (fulfil.granted || fulfil.reason === "already-fulfilled") {
        await adminTables
          .from("payment_reconciliation")
          .update({
            status: "resolved",
            resolved_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("payment_id", row.payment_id);
        result.granted += 1;
      } else {
        result.stillPending += 1;
      }
    }
    return result;
  } catch (e) {
    console.error(
      "[razorpay] reconciliation retry threw",
      e instanceof Error ? e.message : "unknown",
    );
    return result;
  }
}

// ─── Refunds (audit 7.3) ────────────────────────────────────────────────────
// A refunded payment loses what it bought: the subscription is marked
// refunded, the profile plan drops back to free when it still holds the
// refunded plan, and granted credits are clamped back toward zero, never
// below it. Idempotent via payment_refunds (one revoke per payment, ever).

export async function revokeRazorpayPayment(args: {
  userId: string;
  target: CheckoutTarget;
  paymentId: string;
}): Promise<{ revoked: boolean; reason: string }> {
  if (razorpayRefusesTestKeys()) return { revoked: false, reason: "non-live-credentials" };
  const entry = RAZORPAY_CATALOGUE[args.target];
  if (!entry) return { revoked: false, reason: "unknown-target" };
  const kind = entry.kind ?? "plan";
  const { data, error } = await rpc("bw_revoke_razorpay_payment", {
    p_user_id: args.userId,
    p_target: args.target,
    p_payment_id: args.paymentId,
    p_credits: entry.credits,
    p_kind: kind,
    p_fable_microcents: (entry.fableUsd ?? 0) * 1_000_000,
  });
  if (error) {
    console.error("[razorpay] revoke rpc failed", {
      paymentId: args.paymentId,
      target: args.target,
      error: error.message,
    });
    return { revoked: false, reason: "revoke-failed" };
  }
  const outcome = typeof data === "string" ? data : "";
  if (outcome === "already-revoked") {
    return { revoked: false, reason: "already-revoked" };
  }
  if (outcome !== "revoked") {
    console.error("[razorpay] revoke rpc unexpected outcome", {
      paymentId: args.paymentId,
      target: args.target,
      outcome,
    });
    return { revoked: false, reason: "revoke-failed" };
  }
  return { revoked: true, reason: "refunded-revoked" };
}

// ─── Expiry sweeper (audit 7.3) ─────────────────────────────────────────────
// Purchases are one-time 1-month grants with no auto-renewal, so nothing
// ever flips an expired subscription back: sweepExpiredSubscriptions
// downgrades every subscription past current_period_end to free. It is a
// plain server function — call it from a cron (see the audit status file
// for the live-app wiring; there is no auto-renewal to cancel, so no
// cancel endpoint is built — see 7.6).

export async function sweepExpiredSubscriptions(): Promise<{
  swept: number;
  error?: string;
}> {
  const { data, error } = await rpc("bw_sweep_expired_subscriptions", {});
  if (error) {
    console.error("[razorpay] expiry sweep failed", error.message);
    return { swept: 0, error: "sweep-unavailable" };
  }
  return { swept: typeof data === "number" ? data : Number(data) || 0 };
}
