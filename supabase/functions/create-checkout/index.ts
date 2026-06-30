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

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Resolve a usable price ID: explicit price, configured price, or the default
// price of the configured product.
async function resolvePriceId(bodyPriceId?: string): Promise<string> {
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
    // Fall back to the product's first active price.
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
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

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
    const priceId = await resolvePriceId(body.priceId);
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

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ["card"],
      line_items: [{ price: priceId, quantity: 1 }],
      mode: "subscription",
      success_url: successUrl,
      cancel_url: cancelUrl,
      subscription_data: { metadata: { supabase_user_id: user.id } },
    });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
      { status: 400, headers: { ...cors, "Content-Type": "application/json" } },
    );
  }
});
