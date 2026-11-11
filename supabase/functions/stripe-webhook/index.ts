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

const ULTRA_MONTHLY_CREDITS = 2;

function thisMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Adds purchased build credits (top-up pack). Never expires; the monthly
 *  allotment reconciliation only ever tops UP to the plan amount, so a
 *  purchase is never clawed back. Recorded in the ledger as a purchase. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function addBuildCredits(sb: any, userId: string, amount: number) {
  const { data } = await sb
    .from("credits")
    .select("balance")
    .eq("user_id", userId)
    .maybeSingle();
  const current = (data as { balance?: number } | null)?.balance ?? 0;
  await sb
    .from("credits")
    .upsert(
      { user_id: userId, balance: current + amount },
      { onConflict: "user_id" },
    );
  await sb.from("credit_ledger").insert({
    user_id: userId,
    delta: amount,
    reason: "Credit top-up",
    kind: "purchase",
  });
}

/**
 * Adds purchased Fable credit (whole dollars → micro-dollars). The balance
 * never expires; each month the effective Fable allowance is the $2 base
 * plus whatever purchased balance remains (see fable-limit.server.ts).
 * Inline here because this edge function is standalone Deno.
 */
async function addFablePurchased(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sb: any,
  userId: string,
  dollars: number,
): Promise<boolean> {
  try {
    const microcents = Math.max(0, Math.floor(dollars)) * 1_000_000;
    if (microcents <= 0) return false;
    const { data } = await sb
      .from("credits")
      .select("fable_purchased_usd_microcents")
      .eq("user_id", userId)
      .maybeSingle();
    const current =
      (data as { fable_purchased_usd_microcents?: number } | null)
        ?.fable_purchased_usd_microcents ?? 0;
    const { error } = data
      ? await sb
          .from("credits")
          .update({ fable_purchased_usd_microcents: current + microcents })
          .eq("user_id", userId)
      : await sb
          .from("credits")
          .insert({ user_id: userId, fable_purchased_usd_microcents: microcents });
    if (error) throw error;
    await sb.from("credit_ledger").insert({
      user_id: userId,
      delta: 0,
      reason: `Fable credit purchase · $${dollars} Fable use`,
      kind: "purchase",
    });
    return true;
  } catch (e) {
    console.error("[stripe-webhook] fable grant failed", e);
    return false;
  }
}

/** Adds Ultra runs to a user's balance (used for both Premium and top-ups). */
async function addUltraCredits(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sb: any,
  userId: string,
  amount: number,
  atLeast = false,
) {
  const { data } = await sb
    .from("credits")
    .select("ultra_balance")
    .eq("user_id", userId)
    .maybeSingle();
  const current = (data as { ultra_balance?: number } | null)?.ultra_balance ?? 0;
  const next = atLeast ? Math.max(current, amount) : current + amount;
  await sb
    .from("credits")
    .upsert(
      { user_id: userId, ultra_balance: next, ultra_period: thisMonth() },
      { onConflict: "user_id" },
    );
}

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

    // One-time build-credit top-up.
    if (s.mode === "payment" && s.metadata?.pack === "credits") {
      const uid = s.metadata?.supabase_user_id;
      const credits = Number(s.metadata?.credits ?? 0);
      if (uid && credits > 0) await addBuildCredits(sb, uid, credits);
    }
    // One-time selectable Normal credit pack (build credits, 2 / 5 / 10).
    if (s.mode === "payment" && s.metadata?.pack === "normal_credits") {
      const uid = s.metadata?.supabase_user_id;
      const credits = Number(s.metadata?.credits ?? 0);
      if (uid && credits > 0) await addBuildCredits(sb, uid, credits);
    }
    // One-time selectable Fable credit pack ($1 of Fable use per credit).
    if (s.mode === "payment" && s.metadata?.pack === "fable_credits") {
      const uid = s.metadata?.supabase_user_id;
      const credits = Number(s.metadata?.credits ?? 0);
      if (uid && credits > 0) {
        const ok = await addFablePurchased(sb, uid, credits);
        if (!ok) console.error("[stripe-webhook] fable grant failed", { uid, credits });
      }
    }
    // One-time Ultra top-up (legacy).
    if (s.mode === "payment" && s.metadata?.pack === "ultra") {
      const uid = s.metadata?.supabase_user_id;
      const credits = Number(s.metadata?.credits ?? 0);
      if (uid && credits > 0) await addUltraCredits(sb, uid, credits);
    } else if (s.subscription) {
      const sub = await stripe.subscriptions.retrieve(s.subscription as string);
      const uid =
        sub.metadata?.supabase_user_id ?? s.metadata?.supabase_user_id;
      const plan = sub.metadata?.plan ?? s.metadata?.plan ?? "pro";

      await sb.from("subscriptions").upsert(
        {
          user_id: uid,
          stripe_customer_id: s.customer,
          stripe_subscription_id: s.subscription,
          // Pro-level access is what every paid plan unlocks; `plan` records
          // the tier so Premium-only features (Ultra) can check it.
          status: "pro",
          plan,
          current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );
      if (uid) {
        // Upsert, not update: accounts created before profile rows were
        // guaranteed at signup have no profiles row, so a plain update used
        // to silently no-op and leave the billing page stuck on "Free"
        // forever (audit finding #3).
        await sb.from("profiles").upsert(
          { id: uid, plan },
          { onConflict: "id" },
        );
        if (plan === "premium") {
          await addUltraCredits(sb, uid, ULTRA_MONTHLY_CREDITS, true);
        }
      }
    }
  }

  // Monthly renewal of a Premium subscription refreshes the Ultra allowance.
  if (event.type === "invoice.payment_succeeded") {
    const inv = event.data.object as Stripe.Invoice;
    if (inv.subscription) {
      const sub = await stripe.subscriptions.retrieve(inv.subscription as string);
      const uid = sub.metadata?.supabase_user_id;
      if (uid && sub.metadata?.plan === "premium") {
        await addUltraCredits(sb, uid, ULTRA_MONTHLY_CREDITS, true);
      }
    }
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
    const uid = s.metadata?.supabase_user_id;
    if (uid) await sb.from("profiles").upsert({ id: uid, plan: "free" }, { onConflict: "id" });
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
