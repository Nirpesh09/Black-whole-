// POST /api/razorpay-verify — the checkout callback, verified server-side.
//
// Razorpay hands the browser { razorpay_order_id, razorpay_payment_id,
// razorpay_signature }. Only the HMAC check makes it real; a forged callback
// fails here and grants nothing. The webhook repeats the same fulfilment so a
// closed tab cannot lose a paid upgrade.

import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import {
  fulfilRazorpayPayment,
  razorpayConfigured,
  razorpayRefusesTestKeys,
  verifyPaymentSignature,
  type CheckoutTarget,
} from "@/lib/razorpay.server";
import { isCreditPackId } from "@/lib/credit-packs";

declare const process: { env: Record<string, string | undefined> };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const Route = createFileRoute("/api/razorpay-verify")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        if (!razorpayConfigured()) return json({ ok: false, error: "not-configured" }, 503);
        if (razorpayRefusesTestKeys()) return json({ ok: false, error: "not-live" }, 503);
        const auth = request.headers.get("authorization") ?? "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
        if (!token) return json({ ok: false, error: "Sign in first." }, 401);

        const url = process.env["SUPABASE_URL"];
        const key =
          process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"];
        if (!url || !key) return json({ ok: false, error: "Auth is not configured." }, 500);
        const supabase = createClient(url, key, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: userData } = await supabase.auth.getUser(token);
        const userId = userData?.user?.id;
        if (!userId) return json({ ok: false, error: "Sign in first." }, 401);

        let body: {
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
          target?: string;
        };
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return json({ ok: false, error: "Bad request." }, 400);
        }
        const orderId = body.razorpay_order_id ?? "";
        const paymentId = body.razorpay_payment_id ?? "";
        const signature = body.razorpay_signature ?? "";
        const target: CheckoutTarget =
          body.target === "premium" ||
          body.target === "credit_pack" ||
          isCreditPackId(body.target)
            ? (body.target as CheckoutTarget)
            : body.target === "pro"
              ? "pro"
              : "pro";

        if (!orderId || !paymentId || !signature) {
          return json({ ok: false, error: "Missing payment fields." }, 400);
        }
        if (!verifyPaymentSignature({ orderId, paymentId, signature })) {
          console.error("[razorpay-verify] signature mismatch", { orderId, paymentId });
          return json({ ok: false, error: "Payment could not be verified." }, 400);
        }

        const result = await fulfilRazorpayPayment({ userId, target, paymentId, amount: null });
        return json({ ok: true, ...result, target });
      },
    },
  },
});
