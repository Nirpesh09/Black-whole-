// Razorpay — UPI, cards, netbanking and wallets for India.
//
// Why Razorpay: UPI is the default payment rail in India and Razorpay is the
// one gateway that covers UPI + cards + netbanking in a single hosted checkout
// with server-verified signatures. Nothing here trusts the browser: the order
// is created server-side, the returned signature is verified against a hash
// only the server can produce, and the webhook is verified independently so a
// closed tab never loses a purchase.
//
// Keys (server only, never in the client bundle):
//   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET
// Prices are INR paise and can be overridden per environment:
//   RAZORPAY_PRICE_PRO, RAZORPAY_PRICE_PREMIUM, RAZORPAY_PRICE_CREDIT_PACK

import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { CREDIT_PACKS, type CreditPackId } from "@/lib/credit-packs";

declare const process: { env: Record<string, string | undefined> };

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
    amount: Number(process.env["RAZORPAY_PRICE_PRO"] ?? 79_900), // ₹799
    months: 1,
    credits: 300,
    kind: "plan",
  },
  premium: {
    label: "Black Whole Premium",
    amount: Number(process.env["RAZORPAY_PRICE_PREMIUM"] ?? 149_900), // ₹1,499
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

export function razorpayRefusesTestKeys(): boolean {
  return razorpayKeyMode() === "test" && process.env.NODE_ENV === "production";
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
}): Promise<{ orderId: string; amount: number; currency: string; keyId: string }> {
  const entry = RAZORPAY_CATALOGUE[args.target];
  if (!entry) throw new Error("Unknown checkout target");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { Authorization: authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: entry.amount,
      currency: "INR",
      receipt: args.receipt,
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

/**
 * Grants what was paid for. Idempotent: the payment id is written to the ledger
 * as a zero-delta marker first, so a duplicate webhook plus checkout callback
 * can never grant twice.
 */
export async function fulfilRazorpayPayment(args: {
  userId: string;
  target: CheckoutTarget;
  paymentId: string;
  amount: number | null;
}): Promise<{ granted: boolean; reason: string }> {
  const marker = `[razorpay] ${args.paymentId}`;
  const { data: existing } = await supabaseAdmin
    .from("credit_ledger")
    .select("id")
    .eq("user_id", args.userId)
    .ilike("reason", `${marker}%`)
    .limit(1)
    .maybeSingle();
  if (existing) return { granted: false, reason: "already-fulfilled" };

  const entry = RAZORPAY_CATALOGUE[args.target];
  if (!entry) return { granted: false, reason: "unknown-target" };

  await supabaseAdmin.from("credit_ledger").insert({
    user_id: args.userId,
    delta: 0,
    reason: `${marker} fulfilled ${args.target}${args.amount ? ` · ₹${(args.amount / 100).toFixed(2)}` : ""}`,
  });

  // Build-credit top-ups: the legacy 300-credit pack and the selectable
  // Normal packs (2 / 5 / 10). One-time payment, topped-up credits never
  // expire and are never taken away by the monthly refresh.
  if (entry.kind === "normal") {
    const { data: row } = await supabaseAdmin
      .from("credits")
      .select("balance")
      .eq("user_id", args.userId)
      .maybeSingle();
    const balance = Math.max(0, (row?.balance ?? 0) + entry.credits);
    await supabaseAdmin
      .from("credits")
      .upsert({ user_id: args.userId, balance }, { onConflict: "user_id" });
    await supabaseAdmin.from("credit_ledger").insert({
      user_id: args.userId,
      delta: entry.credits,
      reason: `Top-up purchase (Razorpay ${args.paymentId.slice(-8)})`,
    });
    return { granted: true, reason: "credit-pack" };
  }

  // Fable-credit top-ups: selectable Fable packs (2 / 5 / 10). The dollars
  // add to the buyer's Fable allowance on top of the $2 monthly base and
  // never expire (see fable-limit.server.ts). The marker above is already
  // written, matching the existing credit-pack flow: if this grant fails
  // it is logged loudly and needs manual reconciliation — a retry would
  // hit the marker, exactly as for a failed build-credit grant today.
  if (entry.kind === "fable") {
    const { addFablePurchasedMicrocents } = await import("@/lib/fable-limit.server");
    const granted = await addFablePurchasedMicrocents(
      args.userId,
      (entry.fableUsd ?? 0) * 1_000_000,
    );
    if (!granted) {
      console.error("[razorpay] fable grant failed", {
        userId: args.userId,
        target: args.target,
        paymentId: args.paymentId,
      });
      return { granted: false, reason: "fable-grant-failed" };
    }
    await supabaseAdmin.from("credit_ledger").insert({
      user_id: args.userId,
      delta: 0,
      reason: `Fable credit purchase (Razorpay ${args.paymentId.slice(-8)}) · $${entry.fableUsd} Fable use`,
    });
    return { granted: true, reason: "fable-credit" };
  }

  const until = new Date();
  until.setMonth(until.getMonth() + entry.months);
  await supabaseAdmin
    .from("subscriptions")
    .upsert(
      {
        user_id: args.userId,
        plan: args.target,
        status: "active",
        current_period_end: until.toISOString(),
      },
      { onConflict: "user_id" },
    );
  await supabaseAdmin.from("profiles").update({ plan: args.target }).eq("id", args.userId);
  return { granted: true, reason: `plan:${args.target}` };
}
