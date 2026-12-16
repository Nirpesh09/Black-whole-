import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  shouldIgnoreNonLiveStripeEvent,
  verifyStripeCheckoutSession,
  verifyStripeSignature,
  type StripeCheckoutSessionInput,
} from "./payment-verify.ts";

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

// ─── Processed-event idempotency (Stripe retries deliveries) ─────────────
// Stripe redelivers an event until it gets a 2xx, and retries for days, so
// a replayed checkout.session.completed MUST NOT grant twice. Every event
// id is claimed in stripe_processed_events (migration
// 20261203000001_stripe_processed_events.sql, service-role only) BEFORE
// any grant; a duplicate claim means "already processed" and grants
// nothing. The claim is released again if the grant itself fails, so a
// transient failure is retried by Stripe instead of being lost.
// Returns "claimed" | "duplicate" | "unavailable" (table missing or any
// other DB error — fail closed: the caller answers 502 so Stripe retries
// instead of granting without an idempotency record).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function claimStripeEvent(sb: any, event: { id: string; type: string }): Promise<string> {
  const { error } = await sb.from("stripe_processed_events").insert({
    event_id: event.id,
    event_type: event.type,
  });
  if (!error) return "claimed";
  // Postgres unique-violation on the event_id primary key: this event was
  // already claimed (by this or a concurrent delivery).
  if ((error as { code?: string }).code === "23505") return "duplicate";
  console.error("[stripe-webhook] event claim failed", {
    eventId: event.id,
    code: (error as { code?: string }).code,
    message: (error as { message?: string }).message,
  });
  return "unavailable";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function releaseStripeEvent(sb: any, eventId: string): Promise<void> {
  try {
    await sb.from("stripe_processed_events").delete().eq("event_id", eventId);
  } catch (e) {
    console.error("[stripe-webhook] event release failed", {
      eventId,
      error: e instanceof Error ? e.message : "unknown",
    });
  }
}

Deno.serve(async (req) => {
  const raw = await req.text();
  const sig = req.headers.get("stripe-signature");
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";

  // 1. Signature first, before any parsing or state change. The signature
  // is HMAC-SHA256 over "<timestamp>.<raw body>" keyed with the endpoint
  // secret (Stripe docs: "Verify webhook signatures"), with the default
  // 5-minute timestamp tolerance so a captured payload cannot be replayed
  // indefinitely. The raw body is used — never a re-serialised object.
  // A missing secret is a server misconfiguration (500, Stripe retries);
  // a bad/missing signature is a forged or tampered delivery (400, no
  // state change). The secret value is never logged.
  if (!webhookSecret) {
    console.error("[stripe-webhook] STRIPE_WEBHOOK_SECRET is not configured");
    return new Response("Webhook secret is not configured", { status: 500 });
  }
  const sigCheck = await verifyStripeSignature({
    rawBody: raw,
    signatureHeader: sig,
    secret: webhookSecret,
  });
  if (!sigCheck.ok) {
    console.error("[stripe-webhook] signature verification failed", {
      reason: sigCheck.reason,
    });
    return new Response("Invalid signature", { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = JSON.parse(raw) as Stripe.Event;
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  if (!event || typeof event.id !== "string" || typeof event.type !== "string") {
    return new Response("Invalid event", { status: 400 });
  }

  // 2. Test-mode events carry no real money and must never fulfil a
  // production account (same rule as Razorpay's test-key refusal). Test
  // deployments opt in explicitly with STRIPE_ALLOW_TEST_EVENTS=true.
  // Answered 200 so Stripe stops retrying a delivery we will never grant.
  const allowTestEvents = Deno.env.get("STRIPE_ALLOW_TEST_EVENTS") === "true";
  if (shouldIgnoreNonLiveStripeEvent({ livemode: event.livemode, allowTestEvents })) {
    console.error("[stripe-webhook] ignoring test-mode event", { eventId: event.id });
    return new Response(JSON.stringify({ received: true, ignored: "test-mode" }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  const sb = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  if (event.type === "checkout.session.completed") {
    const s = event.data.object as Stripe.Checkout.Session;

    // 3. Business verification — a valid signature proves the event came
    // from Stripe, not that the money moved for the thing claimed. The
    // session must be complete AND paid, in USD, for exactly the catalogue
    // amount of the pack/plan in its server-set metadata. A forged or
    // half-finished session (e.g. a buyer landing on /success without
    // paying) grants nothing. Answered 200: retrying a business-invalid
    // event cannot make it valid.
    const checked = verifyStripeCheckoutSession(s as StripeCheckoutSessionInput);
    if (!checked.ok) {
      console.error("[stripe-webhook] session failed verification", {
        eventId: event.id,
        sessionId: s.id,
        reason: checked.reason,
      });
      return new Response(JSON.stringify({ received: true, ignored: checked.reason }), {
        headers: { "Content-Type": "application/json" },
      });
    }
    const grant = checked.grant;

    // For the legacy pro plan the price lives in Stripe (STRIPE_PRICE_ID),
    // not in code: verify the session total against the retrieved
    // subscription's price before granting. (Premium's $14 is checked in
    // the pure verifier above.)
    let sub: Stripe.Subscription | null = null;
    if (grant.kind === "subscription") {
      try {
        sub = await stripe.subscriptions.retrieve(s.subscription as string);
      } catch (e) {
        console.error("[stripe-webhook] subscription retrieve failed", {
          eventId: event.id,
          error: e instanceof Error ? e.message : "unknown",
        });
        return new Response("Subscription could not be verified", { status: 502 });
      }
      if (sub.status !== "active" && sub.status !== "trialing") {
        console.error("[stripe-webhook] subscription not active", {
          eventId: event.id,
          status: sub.status,
        });
        return new Response(JSON.stringify({ received: true, ignored: "subscription-not-active" }), {
          headers: { "Content-Type": "application/json" },
        });
      }
      if (grant.plan === "pro") {
        const price = sub.items.data[0]?.price;
        const qty = sub.items.data[0]?.quantity ?? 1;
        const unitAmount = price?.unit_amount ?? null;
        const expected = unitAmount !== null ? unitAmount * qty : null;
        if (
          expected === null ||
          (price?.currency ?? "").toLowerCase() !== "usd" ||
          s.amount_total !== expected
        ) {
          console.error("[stripe-webhook] pro session amount differs from Stripe price", {
            eventId: event.id,
            sessionId: s.id,
          });
          return new Response(JSON.stringify({ received: true, ignored: "amount-mismatch" }), {
            headers: { "Content-Type": "application/json" },
          });
        }
      }
    }

    // 4. Idempotency: claim the event id BEFORE granting. A replayed
    // delivery (Stripe retries until 2xx) gets "duplicate" and grants
    // nothing new. If the claim store is unavailable, fail closed with
    // 502 so Stripe retries — never grant without the record.
    const claim = await claimStripeEvent(sb, event);
    if (claim === "duplicate") {
      return new Response(JSON.stringify({ received: true, ignored: "already-processed" }), {
        headers: { "Content-Type": "application/json" },
      });
    }
    if (claim !== "claimed") {
      return new Response("Event store unavailable", { status: 502 });
    }

    try {
      if (grant.kind === "one-time") {
        if (grant.pack === "credits" || grant.pack === "normal_2" || grant.pack === "normal_5" || grant.pack === "normal_10") {
          await addBuildCredits(sb, grant.userId, grant.credits);
        } else if (grant.pack === "fable_2" || grant.pack === "fable_5" || grant.pack === "fable_10") {
          const ok = await addFablePurchased(sb, grant.userId, grant.credits);
          if (!ok) {
            console.error("[stripe-webhook] fable grant failed", {
              eventId: event.id,
              userId: grant.userId,
              credits: grant.credits,
            });
          }
        } else if (grant.pack === "ultra") {
          await addUltraCredits(sb, grant.userId, grant.credits);
        }
      } else {
        const uid =
          sub?.metadata?.supabase_user_id ?? s.metadata?.supabase_user_id ?? grant.userId;
        const plan = sub?.metadata?.plan ?? s.metadata?.plan ?? grant.plan;

        await sb.from("subscriptions").upsert(
          {
            user_id: uid,
            stripe_customer_id: s.customer,
            stripe_subscription_id: s.subscription,
            // Pro-level access is what every paid plan unlocks; `plan` records
            // the tier so Premium-only features (Ultra) can check it.
            status: "pro",
            plan,
            current_period_end: sub
              ? new Date(sub.current_period_end * 1000).toISOString()
              : new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );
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
    } catch (e) {
      // The grant failed after the claim: release the claim so Stripe's
      // retry can grant, instead of losing a paid purchase.
      console.error("[stripe-webhook] grant failed, releasing event claim", {
        eventId: event.id,
        error: e instanceof Error ? e.message : "unknown",
      });
      await releaseStripeEvent(sb, event.id);
      return new Response("Grant failed", { status: 502 });
    }
  }

  // Monthly renewal of a Premium subscription refreshes the Ultra allowance.
  // Idempotent by construction: addUltraCredits with atLeast=true only ever
  // raises the balance to the monthly amount, so a replayed invoice grants
  // nothing new. The invoice must actually be paid.
  if (event.type === "invoice.payment_succeeded") {
    const inv = event.data.object as Stripe.Invoice;
    if (inv.status && inv.status !== "paid") {
      console.error("[stripe-webhook] invoice not paid", {
        eventId: event.id,
        status: inv.status,
      });
    } else if (inv.subscription) {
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
