// POST /api/razorpay-order — creates a real Razorpay order for the signed-in user.
//
// The browser never chooses an amount: it names a plan, and the price comes
// from the server catalogue. Auth is the Supabase access token from the caller.

import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { configuredSupabasePair } from "@/lib/supabase-endpoint.server";
import {
  RAZORPAY_CATALOGUE,
  createRazorpayOrder,
  razorpayConfigured,
  razorpayRefusesTestKeys,
  isCheckoutTarget,
  type CheckoutTarget,
} from "@/lib/razorpay.server";
import { purchaseReadiness, requireNoExistingPaidPlan } from "@/lib/payment-readiness.server";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { readJsonBody } from "@/lib/api";

declare const process: { env: Record<string, string | undefined> };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const Route = createFileRoute("/api/razorpay-order")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        if (!razorpayConfigured()) {
          return json({ error: "Card and UPI payments are not configured yet." }, 503);
        }
        if (razorpayRefusesTestKeys()) {
          return json({ error: "Payments are not live yet — no charge was made." }, 503);
        }
        const auth = request.headers.get("authorization") ?? "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
        if (!token) return json({ error: "Sign in to pay." }, 401);

        const { url, key } = configuredSupabasePair();
        if (!url || !key) return json({ error: "Auth is not configured." }, 500);
        const supabase = createClient(url, key, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: userData, error: userError } = await supabase.auth.getUser(token);
        const userId = userData?.user?.id;
        if (userError || !userId) return json({ error: "Sign in to pay." }, 401);

        // Audit 6.1: order creation mints a real Razorpay order per call, so
        // it gets the shared (per-IP + per-account) rate limit.
        const rl = await checkRateLimitShared(request, {
          limit: 10,
          windowMs: 60_000,
          scope: "razorpay-order",
          identity: userId,
        });
        if (!rl.ok) {
          return new Response(
            JSON.stringify({ error: "Too many payment attempts. Try again shortly." }),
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
        const parsed = await readJsonBody<{ target?: string; environment?: string }>(request, 8192);
        if (!parsed.ok) return parsed.response;
        const body = parsed.body;
        if (body.environment !== "live" && body.environment !== "sandbox") {
          return json({ error: "Specify a valid payment environment." }, 400);
        }
        if (!isCheckoutTarget(body.target))
          return json({ error: "Unknown checkout product." }, 400);
        const target: CheckoutTarget = body.target;
        if (!(await purchaseReadiness(body.environment, userId)).upi) {
          return json(
            {
              error: "UPI checkout is unavailable in this environment. No new payment was started.",
            },
            503,
          );
        }
        if (target === "pro" || target === "premium") {
          try {
            await requireNoExistingPaidPlan(userId, body.environment);
          } catch {
            return json(
              { error: "Could not start another paid plan. Check your billing first." },
              409,
            );
          }
        }

        try {
          const order = await createRazorpayOrder({
            target,
            userId,
            environment: body.environment,
            receipt: `${userId.slice(0, 8)}-${target}-${Date.now()}`,
          });
          return json({
            ...order,
            label: RAZORPAY_CATALOGUE[target].label,
            name: "Black Whole",
            description: RAZORPAY_CATALOGUE[target].label,
            prefillEmail: userData?.user?.email ?? "",
          });
        } catch (e) {
          console.error("[razorpay-order]", e);
          return json({ error: "Could not start the payment. Try again." }, 502);
        }
      },
    },
  },
});
