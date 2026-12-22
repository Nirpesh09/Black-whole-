// POST /api/razorpay-verify — the checkout callback, verified server-side.
//
// Razorpay hands the browser { razorpay_order_id, razorpay_payment_id,
// razorpay_signature }. The HMAC check alone is NOT enough: it binds only
// order_id|payment_id, never the amount or the plan. So after the HMAC
// passes, verifyPaidOrder fetches the order and the payment back from
// Razorpay with the server key and fulfils ONLY the target/amount actually
// paid, for the user the order belongs to (audit 7.1, 7.2). The browser's
// claimed `target` is ignored entirely. The webhook repeats the same
// fulfilment so a closed tab cannot lose a paid upgrade.

import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { configuredSupabasePair } from "@/lib/supabase-endpoint.server";
import {
  fulfilRazorpayPayment,
  logPaymentEvent,
  razorpayConfigured,
  razorpayRefusesTestKeys,
  verifyPaidOrder,
  verifyPaymentSignature,
} from "@/lib/razorpay.server";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { readJsonBody } from "@/lib/api";

declare const process: { env: Record<string, string | undefined> };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Generic client-facing failure: never leaks which check failed. */
const VERIFY_FAILED = "Payment could not be verified.";

export const Route = createFileRoute("/api/razorpay-verify")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        if (!razorpayConfigured()) return json({ ok: false, error: "not-configured" }, 503);
        if (razorpayRefusesTestKeys()) return json({ ok: false, error: "not-live" }, 503);
        const auth = request.headers.get("authorization") ?? "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
        if (!token) return json({ ok: false, error: "Sign in first." }, 401);

        const { url, key } = configuredSupabasePair();
        if (!url || !key) return json({ ok: false, error: "Auth is not configured." }, 500);
        const supabase = createClient(url, key, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: userData } = await supabase.auth.getUser(token);
        const userId = userData?.user?.id;
        if (!userId) return json({ ok: false, error: "Sign in first." }, 401);

        // Audit 6.1: shared (per-IP + per-account) rate limit on verify.
        const rl = await checkRateLimitShared(request, {
          limit: 10,
          windowMs: 60_000,
          scope: "razorpay-verify",
          identity: userId,
        });
        if (!rl.ok) {
          return new Response(
            JSON.stringify({ ok: false, error: "Too many payment attempts. Try again shortly." }),
            {
              status: 429,
              headers: {
                "Content-Type": "application/json",
                "Retry-After": String(Math.ceil((rl.retryAfterMs ?? 60_000) / 1000)),
              },
            },
          );
        }

        // Audit 5.1: byte-capped body read instead of unbounded request.json().
        // NOTE: no `target` is read here — the server derives it from the
        // Razorpay order. A client-sent target is ignored by design.
        const parsed = await readJsonBody<{
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
        }>(request, 8192);
        if (!parsed.ok) return parsed.response;
        const body = parsed.body;
        const orderId = body.razorpay_order_id ?? "";
        const paymentId = body.razorpay_payment_id ?? "";
        const signature = body.razorpay_signature ?? "";

        if (!orderId || !paymentId || !signature) {
          return json({ ok: false, error: "Missing payment fields." }, 400);
        }
        if (!verifyPaymentSignature({ orderId, paymentId, signature })) {
          console.error("[razorpay-verify] signature mismatch", { orderId, paymentId });
          await logPaymentEvent({
            event: "verify_callback",
            paymentId,
            orderId,
            userId,
            outcome: "rejected-bad-signature",
          });
          return json({ ok: false, error: VERIFY_FAILED }, 400);
        }

        // Server-side truth: order owner, captured status, catalogue amount.
        const verified = await verifyPaidOrder({ orderId, paymentId, userId });
        if (!verified.ok) {
          // A real capture that fails here (e.g. a transient Razorpay API
          // error) is still fulfilled by the webhook — never grant on
          // doubt, and never tell the caller which check failed.
          await logPaymentEvent({
            event: "verify_callback",
            paymentId,
            orderId,
            userId,
            outcome: "rejected-not-verified",
            error: verified.reason,
          });
          return json(
            {
              ok: false,
              error:
                "Could not verify this payment. If you were charged, your purchase will complete shortly.",
            },
            400,
          );
        }

        const result = await fulfilRazorpayPayment({
          userId,
          target: verified.target,
          paymentId,
          amount: verified.amount,
        });
        await logPaymentEvent({
          event: "verify_callback",
          paymentId,
          orderId,
          userId,
          target: verified.target,
          amountPaise: verified.amount,
          outcome: result.granted ? "granted" : result.reason,
        });
        if (!result.granted && result.reason !== "already-fulfilled")
          return json(
            {
              ok: false,
              error:
                "Payment activation is pending. Do not pay again; contact support with your payment reference.",
            },
            503,
          );
        return json({ ok: true, ...result, target: verified.target });
      },
    },
  },
});
