import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Resolve the Stripe secret key resiliently — the project secret may be saved
// under a slightly different name, so we check the known aliases.
const STRIPE_SECRET =
  Deno.env.get("STRIPE_SECRET_KEY") ??
  Deno.env.get("STRIP_SECREAT") ??
  Deno.env.get("STRIPE_SECREAT") ??
  "";

const stripe = new Stripe(STRIPE_SECRET, {
  apiVersion: "2024-04-10",
});

// CORS restricted to known app origins — never "*".
const ALLOWED_ORIGINS = [
  "https://blackwhole.online",
  "https://www.blackwhole.online",
  "https://warpai.lovable.app",
];

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Vary": "Origin",
  };
}

// Prices are defined here so the three tiers stay in sync with the app.
const PREMIUM_AMOUNT = 1400; // $14 / month
const ULTRA_PACK_AMOUNT = 500; // $5 one-time
const ULTRA_PACK_CREDITS = 3;
const CREDIT_PACK_AMOUNT = 500; // $5 one-time
const CREDIT_PACK_CREDITS = 150;

// Selectable credit packs (src/lib/credit-packs.ts is the source of truth;
// this edge function is standalone Deno, so the USD-cent amounts are
// copied here and must stay in sync). Normal: $0.0333 per build credit
// (the 150/$5 CREDIT_PACK rate). Fable: $1 per $1 of Fable use.
// NOTE: Stripe rejects charges under $0.50, so the Normal 2/5/10 packs
// ($0.07/$0.17/$0.33) cannot complete on Stripe — Razorpay is the working
// rail for them. Fable packs ($2/$5/$10) work on both rails.
const SELECTABLE_PACKS: Record<
  string,
  { amount: number; credits: number; pack: string; name: string; description: string }
> = {
  normal_2: {
    amount: 7,
    credits: 2,
    pack: "normal_credits",
    name: "2 Normal credits",
    description: "2 build credits for AI website builds. They never expire.",
  },
  normal_5: {
    amount: 17,
    credits: 5,
    pack: "normal_credits",
    name: "5 Normal credits",
    description: "5 build credits for AI website builds. They never expire.",
  },
  normal_10: {
    amount: 33,
    credits: 10,
    pack: "normal_credits",
    name: "10 Normal credits",
    description: "10 build credits for AI website builds. They never expire.",
  },
  fable_2: {
    amount: 200,
    credits: 2,
    pack: "fable_credits",
    name: "2 Fable credits",
    description: "$2 of Fable use (Fable 5, 5.1 or 5.2), on top of the $2 monthly allowance.",
  },
  fable_5: {
    amount: 500,
    credits: 5,
    pack: "fable_credits",
    name: "5 Fable credits",
    description: "$5 of Fable use (Fable 5, 5.1 or 5.2), on top of the $2 monthly allowance.",
  },
  fable_10: {
    amount: 1000,
    credits: 10,
    pack: "fable_credits",
    name: "10 Fable credits",
    description: "$10 of Fable use (Fable 5, 5.1 or 5.2), on top of the $2 monthly allowance.",
  },
};

// Resolve a usable price ID for the Pro plan from server-side config only:
// the configured price, or the default price of the configured product.
// A client-supplied priceId is NEVER accepted (audit 7.1 family — the same
// client-chosen-price flaw as the Razorpay verify path): the body may still
// carry one, but it is ignored here by design.
async function resolveProPriceId(): Promise<string> {
  const envPrice = Deno.env.get("STRIPE_PRICE_ID");
  if (envPrice) return envPrice;

  const productId = Deno.env.get("STRIPE_PRODUCT_ID");
  if (productId) {
    const product = await stripe.products.retrieve(productId);
    const defaultPrice = product.default_price;
    if (typeof defaultPrice === "string" && defaultPrice) return defaultPrice;
    if (defaultPrice && typeof defaultPrice === "object" && defaultPrice.id) {
      return defaultPrice.id;
    }
    const prices = await stripe.prices.list({
      product: productId,
      active: true,
      limit: 1,
    });
    if (prices.data[0]?.id) return prices.data[0].id;
  }

  throw new Error("No Stripe price configured for this product");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders(req) });

  try {
    if (!STRIPE_SECRET) throw new Error("Stripe secret key is not configured");

    const sb = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const token = req.headers.get("Authorization")!.replace("Bearer ", "");
    const {
      data: { user },
    } = await sb.auth.getUser(token);
    if (!user) throw new Error("Not authenticated");

    const body = await req.json().catch(() => ({}));
    const plan: string = body.plan ?? "pro";
    // Only our own hosts may be used as checkout return addresses.
    // Security (warning, 2026-12-03): the old check also accepted ANY
    // `*.lovable.app` host — anyone can publish an app on a Lovable
    // subdomain, so a caller could redirect checkout users to an
    // attacker-controlled page after payment. Only Black Whole's own
    // domain (and this project's own Lovable preview host) are allowed.
    const safeReturn = (raw: unknown, fallback: string): string => {
      try {
        const u = new URL(String(raw ?? ""));
        const h = u.hostname;
        const ok = u.protocol === "https:" &&
          (h === "blackwhole.online" ||
            h.endsWith(".blackwhole.online") ||
            h === "id-preview--efcd0ef4-0b3d-49c5-9d9f-4d10bff3be8b.lovable.app");
        return ok ? u.toString() : fallback;
      } catch {
        return fallback;
      }
    };
    const successUrl = safeReturn(body.successUrl, "https://app.blackwhole.online/dashboard?checkout=success");
    const cancelUrl = safeReturn(body.cancelUrl, "https://app.blackwhole.online/pricing");

    let customerId: string;
    const { data: ex } = await sb
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (ex?.stripe_customer_id) {
      customerId = ex.stripe_customer_id;
    } else {
      const c = await stripe.customers.create({
        email: user.email,
        metadata: { supabase_user_id: user.id },
      });
      customerId = c.id;
      await sb.from("subscriptions").upsert(
        { user_id: user.id, stripe_customer_id: customerId },
        { onConflict: "user_id" },
      );
    }

    let session;

    const selectable = SELECTABLE_PACKS[plan];
    if (selectable) {
      // One-time selectable credit pack (Normal or Fable), fulfilled by the webhook.
      session = await stripe.checkout.sessions.create({
        customer: customerId,
        mode: "payment",
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: selectable.amount,
              product_data: {
                name: `${selectable.name} — Black Whole`,
                description: selectable.description,
              },
            },
          },
        ],
        metadata: {
          supabase_user_id: user.id,
          pack: selectable.pack,
          credits: String(selectable.credits),
        },
        payment_intent_data: {
          metadata: {
            supabase_user_id: user.id,
            pack: selectable.pack,
            credits: String(selectable.credits),
          },
        },
        success_url: successUrl,
        cancel_url: cancelUrl,
      });
    } else if (plan === "credit_pack") {
      // One-time top-up: build credits, fulfilled by the webhook.
      session = await stripe.checkout.sessions.create({
        customer: customerId,
        mode: "payment",
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: CREDIT_PACK_AMOUNT,
              product_data: {
                name: `${CREDIT_PACK_CREDITS} Black Whole build credits`,
                description:
                  "Build credits for AI website builds. They never expire.",
              },
            },
          },
        ],
        metadata: {
          supabase_user_id: user.id,
          pack: "credits",
          credits: String(CREDIT_PACK_CREDITS),
        },
        payment_intent_data: {
          metadata: {
            supabase_user_id: user.id,
            pack: "credits",
            credits: String(CREDIT_PACK_CREDITS),
          },
        },
        success_url: successUrl,
        cancel_url: cancelUrl,
      });
    } else if (plan === "ultra_pack") {
      // One-time top-up: extra Ultra runs, fulfilled by the webhook.
      session = await stripe.checkout.sessions.create({
        customer: customerId,
        mode: "payment",
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: ULTRA_PACK_AMOUNT,
              product_data: {
                name: `${ULTRA_PACK_CREDITS} Warp Ultra runs`,
                description:
                  "Extra runs of Warp's most capable reasoning model.",
              },
            },
          },
        ],
        metadata: {
          supabase_user_id: user.id,
          pack: "ultra",
          credits: String(ULTRA_PACK_CREDITS),
        },
        payment_intent_data: {
          metadata: {
            supabase_user_id: user.id,
            pack: "ultra",
            credits: String(ULTRA_PACK_CREDITS),
          },
        },
        success_url: successUrl,
        cancel_url: cancelUrl,
      });
    } else if (plan === "premium") {
      session = await stripe.checkout.sessions.create({
        customer: customerId,
        mode: "subscription",
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: PREMIUM_AMOUNT,
              recurring: { interval: "month" },
              product_data: {
                name: "Warp Premium",
                description:
                  "Everything in Pro plus Ultra — the most capable reasoning model on Warp.",
              },
            },
          },
        ],
        metadata: { supabase_user_id: user.id, plan: "premium" },
        subscription_data: {
          metadata: { supabase_user_id: user.id, plan: "premium" },
        },
        success_url: successUrl,
        cancel_url: cancelUrl,
      });
    } else {
      const priceId = await resolveProPriceId();
      session = await stripe.checkout.sessions.create({
        customer: customerId,
        payment_method_types: ["card"],
        line_items: [{ price: priceId, quantity: 1 }],
        mode: "subscription",
        metadata: { supabase_user_id: user.id, plan: "pro" },
        success_url: successUrl,
        cancel_url: cancelUrl,
        subscription_data: {
          metadata: { supabase_user_id: user.id, plan: "pro" },
        },
      });
    }

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders(req), "Content-Type": "application/json" },
    });
  } catch (err) {
    // Never return raw error text to the client (upstream messages can
    // leak configuration); log server-side, return a generic envelope.
    console.error("[create-checkout]", err instanceof Error ? err.message : String(err));
    return new Response(
      JSON.stringify({ error: "Could not start checkout. Please try again." }),
      { status: 400, headers: { ...corsHeaders(req), "Content-Type": "application/json" } },
    );
  }
});
