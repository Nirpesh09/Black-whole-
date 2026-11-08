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

declare const process: { env: Record<string, string | undefined> };

export type CheckoutTarget = "pro" | "premium" | "credit_pack";

/** Target → INR paise, membership months, and credits granted. */
export const RAZORPAY_CATALOGUE: Record<
  CheckoutTarget,
  { label: string; amount: number; months: number; credits: number }
> = {
  pro: {
    label: "Black Whole Pro",
    amount: Number(process.env["RAZORPAY_PRICE_PRO"] ?? 79_900), // ₹799
    months: 1,
    credits: 300,
  },
  premium: {
    label: "Black Whole Premium",
    amount: Number(process.env["RAZORPAY_PRICE_PREMIUM"] ?? 149_900), // ₹1,499
    months: 1,
    credits: 1_000,
  },
  credit_pack: {
    label: "Build credits top-up",
    amount: Number(process.env["RAZORPAY_PRICE_CREDIT_PACK"] ?? 29_900), // ₹299
    months: 0,
    credits: 300,
  },
};

export function razorpayConfigured(): boolean {
  return !!(process.env["RAZORPAY_KEY_ID"] && process.env["RAZORPAY_KEY_SECRET"]);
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

  if (args.target === "credit_pack") {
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
