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

// Resolve a usable price ID for the Pro plan: explicit price, configured
// price, or the default price of the configured product.
async function resolveProPriceId(bodyPriceId?: string): Promise<string> {
  if (bodyPriceId) return bodyPriceId;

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
    const successUrl = body.successUrl;
    const cancelUrl = body.cancelUrl;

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

    if (plan === "credit_pack") {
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
      const priceId = await resolveProPriceId(body.priceId);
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
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
      { status: 400, headers: { ...corsHeaders(req), "Content-Type": "application/json" } },
    );
  }
});
