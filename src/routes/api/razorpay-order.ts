// POST /api/razorpay-order — creates a real Razorpay order for the signed-in user.
//
// The browser never chooses an amount: it names a plan, and the price comes
// from the server catalogue. Auth is the Supabase access token from the caller.

import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import {
  RAZORPAY_CATALOGUE,
  createRazorpayOrder,
  razorpayConfigured,
  razorpayRefusesTestKeys,
  type CheckoutTarget,
} from "@/lib/razorpay.server";
import { isCreditPackId } from "@/lib/credit-packs";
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

        const url = process.env["SUPABASE_URL"];
        const key =
          process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"];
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
        const parsed = await readJsonBody<{ target?: string }>(request, 8192);
        if (!parsed.ok) return parsed.response;
        const body = parsed.body;
        let target: CheckoutTarget = "pro";
        if (
          body.target === "premium" ||
          body.target === "credit_pack" ||
          isCreditPackId(body.target)
        ) {
          target = body.target as CheckoutTarget;
        }

        try {
          const order = await createRazorpayOrder({
            target,
            userId,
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
