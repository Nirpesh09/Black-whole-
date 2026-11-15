// POST /api/razorpay-webhook — the authoritative fulfilment path.
//
// Configure this URL in the Razorpay dashboard with RAZORPAY_WEBHOOK_SECRET.
// payment.captured and payment_link.paid both land here; fulfilment is
// idempotent, so this plus the checkout callback can never double-grant.

import { createFileRoute } from "@tanstack/react-router";
import {
  fulfilRazorpayPayment,
  razorpayRefusesTestKeys,
  verifyWebhookSignature,
  type CheckoutTarget,
} from "@/lib/razorpay.server";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const Route = createFileRoute("/api/razorpay-webhook")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const raw = await request.text();
        const signature = request.headers.get("x-razorpay-signature");
        if (!verifyWebhookSignature(raw, signature)) {
          return json({ ok: false, error: "bad-signature" }, 400);
        }
        // A test-mode delivery must never fulfil a production account. Answer
        // 200 so Razorpay stops retrying, but grant nothing.
        if (razorpayRefusesTestKeys()) {
          return json({ ok: true, skipped: "test-keys-in-production" });
        }
        let event: {
          event?: string;
          payload?: {
            payment?: {
              entity?: {
                id?: string;
                amount?: number;
                notes?: Record<string, string>;
              };
            };
          };
        };
        try {
          event = JSON.parse(raw) as typeof event;
        } catch {
          return json({ ok: false, error: "bad-json" }, 400);
        }
        const entity = event.payload?.payment?.entity;
        const notes = entity?.notes ?? {};
        const userId = notes.user_id ?? "";
        const target = (notes.target ?? "pro") as CheckoutTarget;
        const paymentId = entity?.id ?? "";
        if (!userId || !paymentId) return json({ ok: true, ignored: "no-payment" });

        const result = await fulfilRazorpayPayment({
          userId,
          target,
          paymentId,
          amount: entity?.amount ?? null,
        });
        return json({ ok: true, event: event.event ?? null, ...result });
      },
    },
  },
});
