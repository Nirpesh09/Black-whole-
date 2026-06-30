import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const STRIPE_SECRET =
  Deno.env.get("STRIPE_SECRET_KEY") ??
  Deno.env.get("STRIP_SECREAT") ??
  Deno.env.get("STRIPE_SECREAT") ??
  "";

const stripe = new Stripe(STRIPE_SECRET, {
  apiVersion: "2024-04-10",
});

Deno.serve(async (req) => {
  const sig = req.headers.get("stripe-signature")!;
  const body = await req.text();

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      body,
      sig,
      Deno.env.get("STRIPE_WEBHOOK_SECRET")!,
    );
  } catch (err) {
    return new Response(
      `Error: ${err instanceof Error ? err.message : String(err)}`,
      { status: 400 },
    );
  }

  const sb = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  if (event.type === "checkout.session.completed") {
    const s = event.data.object as Stripe.Checkout.Session;
    const sub = await stripe.subscriptions.retrieve(s.subscription as string);
    const uid =
      sub.metadata?.supabase_user_id ??
      (s.subscription_data as any)?.metadata?.supabase_user_id;
    await sb.from("subscriptions").upsert(
      {
        user_id: uid,
        stripe_customer_id: s.customer,
        stripe_subscription_id: s.subscription,
        status: "pro",
        plan: "pro",
        current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
  }

  if (event.type === "customer.subscription.deleted") {
    const s = event.data.object as Stripe.Subscription;
    await sb
      .from("subscriptions")
      .update({
        status: "free",
        plan: "free",
        updated_at: new Date().toISOString(),
      })
      .eq("stripe_subscription_id", s.id);
  }

  if (event.type === "invoice.payment_failed") {
    const inv = event.data.object as Stripe.Invoice;
    await sb
      .from("subscriptions")
      .update({ status: "past_due", updated_at: new Date().toISOString() })
      .eq("stripe_customer_id", inv.customer);
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { "Content-Type": "application/json" },
  });
});
