// POST /api/razorpay-webhook — the authoritative fulfilment path.
//
// Configure this URL in the Razorpay dashboard with RAZORPAY_WEBHOOK_SECRET.
// Only payment.captured (and payment_link.paid) with a captured payment
// entity can fulfil, and only for the amount the catalogue charges for the
// target recorded on the order — the payment is fetched back from Razorpay
// server-side before granting (audit 7.1, 7.2, 6.6). Failed/authorized
// payments grant nothing. payment.refunded revokes what was bought (audit
// 7.3). Every event is logged to payment_events (audit 10.5) — never the
// webhook secret, the signature value, or card/bank details.

import { createFileRoute } from "@tanstack/react-router";
import {
  RAZORPAY_CATALOGUE,
  fetchRazorpayOrder,
  fetchRazorpayDispute,
  fetchRazorpayPayment,
  findPaidTarget,
  fulfilRazorpayPayment,
  isCheckoutTarget,
  logPaymentEvent,
  razorpayRefusesTestKeys,
  revokeRazorpayPayment,
  verifyWebhookSignature,
  type CheckoutTarget,
} from "@/lib/razorpay.server";
import { verifyRazorpayCapturedPayment, verifyRazorpayRefund } from "@/lib/payment-webhook-verify";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type WebhookPaymentEntity = {
  id?: string;
  order_id?: string;
  amount?: number;
  status?: string;
  notes?: Record<string, string>;
};

type WebhookEvent = {
  event?: string;
  payload?: {
    payment?: { entity?: WebhookPaymentEntity };
    dispute?: { entity?: { id?: string } };
    refund?: { entity?: { payment_id?: string } };
  };
};

/** Best-effort event-type sniff for logging a rejected (untrusted) body. */
function sniffEventType(raw: string): string | null {
  try {
    const parsed = JSON.parse(raw) as { event?: unknown };
    return typeof parsed.event === "string" ? parsed.event : null;
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/api/razorpay-webhook")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const raw = await request.text();
        const signature = request.headers.get("x-razorpay-signature");
        if (!verifyWebhookSignature(raw, signature)) {
          // Log the failure (event type only — never the signature value).
          await logPaymentEvent({
            event: sniffEventType(raw) ?? "unknown",
            outcome: "rejected-bad-signature",
          });
          return json({ ok: false, error: "bad-signature" }, 400);
        }
        // A test-mode delivery must never fulfil a production account. Answer
        // 200 so Razorpay stops retrying, but grant nothing.
        if (razorpayRefusesTestKeys()) {
          await logPaymentEvent({
            event: sniffEventType(raw) ?? "unknown",
            outcome: "skipped-test-keys",
          });
          return json({ ok: true, skipped: "test-keys-in-production" });
        }
        let event: WebhookEvent;
        try {
          event = JSON.parse(raw) as WebhookEvent;
        } catch {
          await logPaymentEvent({ event: "unknown", outcome: "rejected-bad-json" });
          return json({ ok: false, error: "bad-json" }, 400);
        }
        const eventType = event.event ?? "unknown";
        const entity = event.payload?.payment?.entity;

        // ── Capture: the only fulfilment path ──────────────────────────
        if (eventType === "payment.captured" || eventType === "payment_link.paid") {
          const paymentId = entity?.id ?? "";
          if (!entity || !paymentId) {
            await logPaymentEvent({ event: eventType, outcome: "ignored-no-payment" });
            return json({ ok: true, ignored: "no-payment" });
          }
          // The webhook payload is HMAC-authenticated, but fulfilment
          // still requires a captured payment — a failed/authorized
          // delivery must never grant (audit 7.2).
          if (entity.status !== "captured") {
            await logPaymentEvent({
              event: eventType,
              paymentId,
              orderId: entity.order_id ?? null,
              outcome: "ignored-not-captured",
            });
            return json({ ok: true, ignored: "not-captured" });
          }
          // The order is the server-side record of what was bought and by
          // whom (created by /api/razorpay-order with notes target/user_id).
          // The target/user are derived from THAT record, never from the
          // payload's notes alone: payload notes are only accepted when
          // they agree with the order.
          const orderId = entity.order_id ?? "";
          if (!orderId) {
            await logPaymentEvent({
              event: eventType,
              paymentId,
              outcome: "ignored-no-order",
            });
            return json({ ok: true, ignored: "no-order" });
          }
          const order = await fetchRazorpayOrder(orderId);
          if (!order) {
            // Transient Razorpay API failure: answer 502 so Razorpay
            // retries the delivery instead of granting on doubt.
            await logPaymentEvent({
              event: eventType,
              paymentId,
              orderId,
              outcome: "verify-fetch-failed",
            });
            return json({ ok: false, error: "verify-fetch-failed" }, 502);
          }
          const orderTarget = order.notes?.["target"];
          const orderUserId = order.notes?.["user_id"];
          if (
            typeof orderTarget !== "string" ||
            !isCheckoutTarget(orderTarget) ||
            typeof orderUserId !== "string" ||
            !orderUserId
          ) {
            await logPaymentEvent({
              event: eventType,
              paymentId,
              orderId,
              outcome: "ignored-missing-notes",
            });
            return json({ ok: true, ignored: "missing-notes" });
          }
          const notes = entity.notes ?? {};
          if (
            (notes.user_id && notes.user_id !== orderUserId) ||
            (notes.target && notes.target !== orderTarget)
          ) {
            await logPaymentEvent({
              event: eventType,
              paymentId,
              orderId,
              userId: orderUserId,
              target: orderTarget,
              outcome: "notes-mismatch",
            });
            return json({ ok: true, ignored: "notes-mismatch" });
          }
          const userId = orderUserId;
          const target = orderTarget;
          const entry = RAZORPAY_CATALOGUE[target as CheckoutTarget];
          // Server-side check (audit 7.1): fetch the payment from
          // Razorpay and confirm it is captured, in INR, for exactly the
          // catalogue price of the target on the order, and that it
          // belongs to that order. A transient fetch failure returns 502
          // so Razorpay retries the delivery.
          const fetched = await fetchRazorpayPayment(paymentId);
          if (!fetched) {
            await logPaymentEvent({
              event: eventType,
              paymentId,
              orderId,
              userId,
              target: target as CheckoutTarget,
              outcome: "verify-fetch-failed",
            });
            return json({ ok: false, error: "verify-fetch-failed" }, 502);
          }
          const verified = verifyRazorpayCapturedPayment({
            payment: fetched,
            order,
            expectedAmountPaise: entry.amount,
          });
          if (!verified.ok) {
            await logPaymentEvent({
              event: eventType,
              paymentId,
              orderId,
              userId,
              target: target as CheckoutTarget,
              amountPaise: fetched.amount,
              outcome: verified.reason,
            });
            return json({ ok: true, ignored: verified.reason });
          }
          const result = await fulfilRazorpayPayment({
            userId,
            target: target as CheckoutTarget,
            paymentId,
            amount: fetched.amount,
          });
          await logPaymentEvent({
            event: eventType,
            paymentId,
            orderId: entity.order_id ?? null,
            userId,
            target: target as CheckoutTarget,
            amountPaise: fetched.amount,
            outcome: result.granted ? "granted" : result.reason,
          });
          if (!result.granted && result.reason === "fulfilment-failed")
            return json({ ok: false, error: "fulfilment-pending" }, 503);
          return json({ ok: true, event: eventType, ...result });
        }

        // ── Refund: revoke what the payment bought (audit 7.3) ────────
        if (eventType === "payment.refunded") {
          const paymentId = entity?.id ?? event.payload?.refund?.entity?.payment_id ?? "";
          if (!paymentId) {
            await logPaymentEvent({ event: eventType, outcome: "ignored-no-payment" });
            return json({ ok: true, ignored: "no-payment" });
          }
          const notes = entity?.notes ?? {};
          let userId = notes.user_id ?? "";
          let target = notes.target ?? "";
          if (!userId || !isCheckoutTarget(target)) {
            // Fall back to the fulfilment log: who was granted for this
            // payment id, and what.
            const prior = await findPaidTarget(paymentId);
            if (prior) {
              userId = prior.userId;
              target = prior.target;
            }
          }
          if (!userId || !isCheckoutTarget(target)) {
            await logPaymentEvent({
              event: eventType,
              paymentId,
              outcome: "refunded-unknown-payment",
            });
            return json({ ok: true, ignored: "unknown-payment" });
          }
          // A payment.refunded event fires for FULL and PARTIAL refunds,
          // but a payment only moves to `refunded` when the entire amount
          // is refunded — a partial refund leaves it `captured`. Revoking
          // on the event alone would take away a purchase a customer only
          // partly refunded. So the payment is fetched back from Razorpay
          // and only a fully-refunded payment is revoked; a partial refund
          // is logged for a human to follow up. A fetch failure answers
          // 502 so Razorpay retries instead of revoking on doubt.
          const fetchedRefund = await fetchRazorpayPayment(paymentId);
          if (!fetchedRefund) {
            await logPaymentEvent({
              event: eventType,
              paymentId,
              userId,
              target: target as CheckoutTarget,
              outcome: "verify-fetch-failed",
            });
            return json({ ok: false, error: "verify-fetch-failed" }, 502);
          }
          const refundCheck = verifyRazorpayRefund({ payment: fetchedRefund });
          if (!refundCheck.ok) {
            await logPaymentEvent({
              event: eventType,
              paymentId,
              userId,
              target: target as CheckoutTarget,
              outcome:
                refundCheck.reason === "partial-refund"
                  ? "ignored-partial-refund"
                  : "ignored-not-refunded",
            });
            return json({ ok: true, ignored: refundCheck.reason });
          }
          const revoked = await revokeRazorpayPayment({
            userId,
            target: target as CheckoutTarget,
            paymentId,
          });
          await logPaymentEvent({
            event: eventType,
            paymentId,
            userId,
            target: target as CheckoutTarget,
            outcome: revoked.revoked ? "refunded-revoked" : revoked.reason,
          });
          if (revoked.reason === "revoke-failed") return json({ok:false,error:"adjustment-pending"},503);
          return json({ ok: true, event: eventType, ...revoked });
        }

        if (eventType === "payment.dispute.lost") {
          const id = event.payload?.dispute?.entity?.id;
          if (!id) return json({ok:false,error:"missing-dispute"},400);
          const dispute = await fetchRazorpayDispute(id);
          if (!dispute || dispute.id !== id) return json({ok:false,error:"verification-pending"},503);
          const paymentId = dispute.payment_id;
          if (dispute.status !== "lost" || !paymentId || (entity?.id && paymentId !== entity.id)) {
            return json({ok:true,ignored:"not-confirmed"});
          }
          const prior = await findPaidTarget(paymentId);
          if (!prior) {
            await logPaymentEvent({ event:eventType,paymentId,outcome:"dispute-review-unmatched" });
            return json({ok:false,error:"payment-review"},503);
          }
          const payment = await fetchRazorpayPayment(paymentId);
          if (!payment || payment.id !== paymentId) return json({ok:false,error:"verification-pending"},503);
          if (payment.currency !== "INR" || dispute.currency !== payment.currency || payment.amount <= 0 ||
              payment.amount !== prior.amountPaise || dispute.amount_deducted !== payment.amount) {
            await logPaymentEvent({event:eventType,paymentId,outcome:"dispute-review-amount"});
            return json({ok:true,review:true});
          }
          const result = await revokeRazorpayPayment({paymentId, userId:prior.userId,target:prior.target});
          const ok = result.revoked || result.reason==="already-revoked";
          await logPaymentEvent({event:eventType,paymentId,userId:prior.userId,target:prior.target,outcome:result.revoked ? "dispute-revoked" : result.reason});
          return json({ok,event:eventType},ok?200:503);
        }

        // Non-final disputes and subscription events cannot claw back a purchase.
        if (eventType.startsWith("subscription.")) {
          await logPaymentEvent({
            event: eventType,
            paymentId: entity?.id ?? null,
            outcome: "ignored-subscription-event",
          });
          return json({ ok: true, ignored: "subscription-event" });
        }
        if (eventType.startsWith("payment.dispute.")) {
          await logPaymentEvent({
            event: eventType,
            paymentId: entity?.id ?? null,
            outcome: "ignored-dispute",
          });
          return json({ ok: true, ignored: "dispute-event" });
        }

        // Everything else (payment.failed, payment.authorized, order.paid,
        // …) is logged and ignored — it must never fulfil.
        await logPaymentEvent({
          event: eventType,
          paymentId: entity?.id ?? null,
          orderId: entity?.order_id ?? null,
          outcome: "ignored",
        });
        return json({ ok: true, event: eventType, ignored: eventType });
      },
    },
  },
});
