/**
 * @vitest-environment node
 *
 * Payment-webhook verification tests. The module under test is pure (no I/O,
 * no gateway calls): signature checks use WebCrypto, so this file runs in
 * the Node environment rather than the repo's default jsdom one.
 *
 * The signing secret below is a TEST-ONLY value invented for these tests.
 * It is not a real secret and must never be used outside this file.
 */
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  MemoryProcessedEventStore,
  STRIPE_PREMIUM_AMOUNT_CENTS,
  shouldIgnoreNonLiveStripeEvent,
  verifyRazorpayCapturedPayment,
  verifyRazorpayRefund,
  verifyStripeCheckoutSession,
  verifyStripeSignature,
  type RazorpayOrderInput,
  type RazorpayPaymentInput,
  type StripeCheckoutSessionInput,
} from "../payment-webhook-verify";

const TEST_STRIPE_SECRET = "whsec_test_only_not_a_real_secret";
const NOW_MS = 1_796_200_000_000;

function stripeHeader(body: string, secret: string, tSeconds: number): string {
  const v1 = createHmac("sha256", secret).update(`${tSeconds}.${body}`).digest("hex");
  return `t=${tSeconds},v1=${v1}`;
}

function paidSession(
  overrides: Partial<StripeCheckoutSessionInput> = {},
): StripeCheckoutSessionInput {
  return {
    id: "cs_test_123",
    mode: "payment",
    status: "complete",
    payment_status: "paid",
    amount_total: 500,
    currency: "usd",
    metadata: { supabase_user_id: "user-1", pack: "credits", credits: "150" },
    ...overrides,
  };
}

describe("verifyStripeSignature", () => {
  const body = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });
  const t = Math.floor(NOW_MS / 1000);

  it("accepts a valid signature", async () => {
    const res = await verifyStripeSignature({
      rawBody: body,
      signatureHeader: stripeHeader(body, TEST_STRIPE_SECRET, t),
      secret: TEST_STRIPE_SECRET,
      nowMs: NOW_MS,
    });
    expect(res).toEqual({ ok: true });
  });

  it("rejects a tampered payload with the same header", async () => {
    const res = await verifyStripeSignature({
      rawBody: body + " ",
      signatureHeader: stripeHeader(body, TEST_STRIPE_SECRET, t),
      secret: TEST_STRIPE_SECRET,
      nowMs: NOW_MS,
    });
    expect(res).toEqual({ ok: false, reason: "signature-mismatch" });
  });

  it("rejects a signature made with the wrong secret", async () => {
    const res = await verifyStripeSignature({
      rawBody: body,
      signatureHeader: stripeHeader(body, "whsec_test_only_wrong_secret", t),
      secret: TEST_STRIPE_SECRET,
      nowMs: NOW_MS,
    });
    expect(res).toEqual({ ok: false, reason: "signature-mismatch" });
  });

  it("rejects a stale timestamp outside the 5-minute tolerance", async () => {
    const res = await verifyStripeSignature({
      rawBody: body,
      signatureHeader: stripeHeader(body, TEST_STRIPE_SECRET, t - 400),
      secret: TEST_STRIPE_SECRET,
      nowMs: NOW_MS,
    });
    expect(res).toEqual({ ok: false, reason: "timestamp-out-of-tolerance" });
  });

  it("accepts a timestamp just inside the tolerance", async () => {
    const res = await verifyStripeSignature({
      rawBody: body,
      signatureHeader: stripeHeader(body, TEST_STRIPE_SECRET, t - 299),
      secret: TEST_STRIPE_SECRET,
      nowMs: NOW_MS,
    });
    expect(res).toEqual({ ok: true });
  });

  it("rejects a missing signature and a missing secret", async () => {
    await expect(
      verifyStripeSignature({ rawBody: body, signatureHeader: null, secret: TEST_STRIPE_SECRET, nowMs: NOW_MS }),
    ).resolves.toEqual({ ok: false, reason: "missing-signature" });
    await expect(
      verifyStripeSignature({
        rawBody: body,
        signatureHeader: stripeHeader(body, TEST_STRIPE_SECRET, t),
        secret: "",
        nowMs: NOW_MS,
      }),
    ).resolves.toEqual({ ok: false, reason: "missing-secret" });
  });

  it("accepts when one of several v1 signatures matches", async () => {
    const good = createHmac("sha256", TEST_STRIPE_SECRET).update(`${t}.${body}`).digest("hex");
    const header = `t=${t},v1=${"0".repeat(64)},v1=${good}`;
    const res = await verifyStripeSignature({
      rawBody: body,
      signatureHeader: header,
      secret: TEST_STRIPE_SECRET,
      nowMs: NOW_MS,
    });
    expect(res).toEqual({ ok: true });
  });

  it("ignores unsigned debug metadata and never verifies from it alone", async () => {
    const good = stripeHeader(body, TEST_STRIPE_SECRET, t);
    const withDebug = `${good},secret=whsec_debug,payload=deadbeef`;
    await expect(
      verifyStripeSignature({ rawBody: body, signatureHeader: withDebug, secret: TEST_STRIPE_SECRET, nowMs: NOW_MS }),
    ).resolves.toEqual({ ok: true });
    // Debug metadata alone (no v1) must not authenticate anything.
    await expect(
      verifyStripeSignature({
        rawBody: body,
        signatureHeader: `t=${t},payload=deadbeef`,
        secret: TEST_STRIPE_SECRET,
        nowMs: NOW_MS,
      }),
    ).resolves.toEqual({ ok: false, reason: "missing-v1" });
  });
});

describe("verifyStripeCheckoutSession", () => {
  it("grants a valid paid credit-pack session for the catalogue amount", () => {
    const res = verifyStripeCheckoutSession(paidSession());
    expect(res).toEqual({
      ok: true,
      grant: { kind: "one-time", pack: "credits", userId: "user-1", credits: 150, amountCents: 500 },
    });
  });

  it("grants a valid paid fable pack", () => {
    const res = verifyStripeCheckoutSession(
      paidSession({
        amount_total: 500,
        metadata: { supabase_user_id: "user-1", pack: "fable_5", credits: "5" },
      }),
    );
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.grant).toMatchObject({ kind: "one-time", pack: "fable_5", credits: 5 });
  });

  it("rejects an unpaid session: a client landing on /success without paying grants nothing", () => {
    // This is the client-only-success case: the buyer reached the success
    // URL (or faked the redirect) but Stripe reports no payment.
    const res = verifyStripeCheckoutSession(paidSession({ payment_status: "unpaid" }));
    expect(res).toEqual({ ok: false, reason: "payment-not-paid" });
  });

  it("rejects an incomplete session", () => {
    expect(verifyStripeCheckoutSession(paidSession({ status: "open" }))).toEqual({
      ok: false,
      reason: "session-not-complete",
    });
  });

  it("rejects an amount that differs from the catalogue price", () => {
    expect(verifyStripeCheckoutSession(paidSession({ amount_total: 499 }))).toEqual({
      ok: false,
      reason: "amount-mismatch",
    });
    // A $0 session for a $5 pack must never grant.
    expect(verifyStripeCheckoutSession(paidSession({ amount_total: 0 }))).toEqual({
      ok: false,
      reason: "amount-mismatch",
    });
  });

  it("rejects a non-USD currency", () => {
    expect(verifyStripeCheckoutSession(paidSession({ currency: "eur" }))).toEqual({
      ok: false,
      reason: "currency-mismatch",
    });
  });

  it("rejects metadata credits that disagree with the catalogue pack", () => {
    const res = verifyStripeCheckoutSession(
      paidSession({ metadata: { supabase_user_id: "user-1", pack: "credits", credits: "999" } }),
    );
    expect(res).toEqual({ ok: false, reason: "credits-mismatch" });
  });

  it("rejects an unknown pack and a missing user id", () => {
    expect(
      verifyStripeCheckoutSession(
        paidSession({ metadata: { supabase_user_id: "user-1", pack: "free", credits: "1" } }),
      ),
    ).toEqual({ ok: false, reason: "unknown-pack" });
    expect(
      verifyStripeCheckoutSession(paidSession({ metadata: { pack: "credits", credits: "150" } })),
    ).toEqual({ ok: false, reason: "missing-user" });
  });

  it("grants a valid paid premium subscription at the catalogue amount", () => {
    const res = verifyStripeCheckoutSession({
      id: "cs_test_sub",
      mode: "subscription",
      status: "complete",
      payment_status: "paid",
      amount_total: STRIPE_PREMIUM_AMOUNT_CENTS,
      currency: "usd",
      subscription: "sub_123",
      metadata: { supabase_user_id: "user-1", plan: "premium" },
    });
    expect(res).toEqual({
      ok: true,
      grant: { kind: "subscription", plan: "premium", userId: "user-1", expectedAmountCents: 1400 },
    });
  });

  it("rejects a premium subscription whose amount is not the catalogue price", () => {
    const res = verifyStripeCheckoutSession({
      id: "cs_test_sub",
      mode: "subscription",
      status: "complete",
      payment_status: "paid",
      amount_total: 100,
      currency: "usd",
      subscription: "sub_123",
      metadata: { supabase_user_id: "user-1", plan: "premium" },
    });
    expect(res).toEqual({ ok: false, reason: "amount-mismatch" });
  });

  it("accepts a paid pro subscription but leaves the amount to the Stripe price check", () => {
    const res = verifyStripeCheckoutSession({
      id: "cs_test_sub",
      mode: "subscription",
      status: "complete",
      payment_status: "paid",
      amount_total: 1999,
      currency: "usd",
      subscription: "sub_123",
      metadata: { supabase_user_id: "user-1", plan: "pro" },
    });
    expect(res).toEqual({
      ok: true,
      grant: { kind: "subscription", plan: "pro", userId: "user-1", expectedAmountCents: null },
    });
  });

  it("rejects a subscription session with no subscription id or an unknown plan", () => {
    const base = {
      id: "cs_test_sub",
      mode: "subscription",
      status: "complete",
      payment_status: "paid",
      amount_total: 1400,
      currency: "usd",
      metadata: { supabase_user_id: "user-1", plan: "premium" },
    } as const;
    expect(verifyStripeCheckoutSession({ ...base })).toEqual({
      ok: false,
      reason: "missing-subscription",
    });
    expect(
      verifyStripeCheckoutSession({
        ...base,
        subscription: "sub_123",
        metadata: { supabase_user_id: "user-1", plan: "enterprise" },
      }),
    ).toEqual({ ok: false, reason: "unknown-plan" });
  });
});

describe("verifyRazorpayCapturedPayment", () => {
  const payment: RazorpayPaymentInput = {
    id: "pay_123",
    order_id: "order_123",
    amount: 79_900,
    currency: "INR",
    status: "captured",
  };
  const order: RazorpayOrderInput = {
    id: "order_123",
    amount: 79_900,
    currency: "INR",
    notes: { target: "pro", user_id: "user-1" },
  };

  it("accepts a captured payment for the catalogue amount, reading target/user from the order", () => {
    expect(verifyRazorpayCapturedPayment({ payment, order, expectedAmountPaise: 79_900 })).toEqual({
      ok: true,
      userId: "user-1",
      target: "pro",
    });
  });

  it("rejects an amount mismatch on the payment", () => {
    expect(
      verifyRazorpayCapturedPayment({ payment: { ...payment, amount: 100 }, order, expectedAmountPaise: 79_900 }),
    ).toEqual({ ok: false, reason: "amount-mismatch" });
  });

  it("rejects a non-INR currency on the payment or the order", () => {
    expect(
      verifyRazorpayCapturedPayment({ payment: { ...payment, currency: "USD" }, order, expectedAmountPaise: 79_900 }),
    ).toEqual({ ok: false, reason: "currency-mismatch" });
    expect(
      verifyRazorpayCapturedPayment({ payment, order: { ...order, currency: "USD" }, expectedAmountPaise: 79_900 }),
    ).toEqual({ ok: false, reason: "currency-mismatch" });
  });

  it("rejects a payment that is not captured", () => {
    expect(
      verifyRazorpayCapturedPayment({ payment: { ...payment, status: "authorized" }, order, expectedAmountPaise: 79_900 }),
    ).toEqual({ ok: false, reason: "payment-not-captured" });
    expect(
      verifyRazorpayCapturedPayment({ payment: { ...payment, status: "failed" }, order, expectedAmountPaise: 79_900 }),
    ).toEqual({ ok: false, reason: "payment-not-captured" });
  });

  it("rejects an order amount mismatch and a payment from another order", () => {
    expect(
      verifyRazorpayCapturedPayment({ payment, order: { ...order, amount: 1 }, expectedAmountPaise: 79_900 }),
    ).toEqual({ ok: false, reason: "order-amount-mismatch" });
    expect(
      verifyRazorpayCapturedPayment({ payment: { ...payment, order_id: "order_999" }, order, expectedAmountPaise: 79_900 }),
    ).toEqual({ ok: false, reason: "payment-order-mismatch" });
  });

  it("rejects a missing order and an order without target/user notes", () => {
    expect(verifyRazorpayCapturedPayment({ payment, order: null, expectedAmountPaise: 79_900 })).toEqual({
      ok: false,
      reason: "order-not-found",
    });
    expect(
      verifyRazorpayCapturedPayment({ payment, order: { ...order, notes: {} }, expectedAmountPaise: 79_900 }),
    ).toEqual({ ok: false, reason: "order-missing-target" });
    expect(
      verifyRazorpayCapturedPayment({
        payment,
        order: { ...order, notes: { target: "pro" } },
        expectedAmountPaise: 79_900,
      }),
    ).toEqual({ ok: false, reason: "order-missing-user" });
  });
});

describe("verifyRazorpayRefund", () => {
  it("allows revocation only for a fully refunded payment", () => {
    expect(
      verifyRazorpayRefund({ payment: { id: "pay_1", status: "refunded", refund_status: "full" } }),
    ).toEqual({ ok: true, refund: "full" });
  });

  it("refuses to auto-revoke a partial refund (payment stays captured)", () => {
    expect(
      verifyRazorpayRefund({
        payment: { id: "pay_1", status: "captured", refund_status: "partial", amount_refunded: 10_000 },
      }),
    ).toEqual({ ok: false, reason: "partial-refund" });
  });

  it("refuses to revoke a payment that is not refunded at all", () => {
    expect(verifyRazorpayRefund({ payment: { id: "pay_1", status: "captured" } })).toEqual({
      ok: false,
      reason: "not-refunded",
    });
  });
});

describe("MemoryProcessedEventStore (duplicate-event idempotency)", () => {
  it("claims an event id once; a second delivery is a duplicate and grants nothing new", () => {
    const store = new MemoryProcessedEventStore();
    let grants = 0;
    const deliver = (eventId: string) => {
      if (!store.claim(eventId)) return "duplicate";
      grants += 1;
      return "granted";
    };
    expect(deliver("evt_1")).toBe("granted");
    expect(deliver("evt_1")).toBe("duplicate");
    expect(deliver("evt_1")).toBe("duplicate");
    expect(grants).toBe(1);
    expect(store.has("evt_1")).toBe(true);
    expect(store.size).toBe(1);
  });

  it("releasing a claim lets a failed grant be retried", () => {
    const store = new MemoryProcessedEventStore();
    expect(store.claim("evt_2")).toBe(true);
    store.release("evt_2");
    expect(store.claim("evt_2")).toBe(true);
  });
});

describe("shouldIgnoreNonLiveStripeEvent", () => {
  it("ignores test-mode events unless test events are explicitly allowed", () => {
    expect(shouldIgnoreNonLiveStripeEvent({ livemode: false, allowTestEvents: false })).toBe(true);
    expect(shouldIgnoreNonLiveStripeEvent({ livemode: false, allowTestEvents: true })).toBe(false);
    expect(shouldIgnoreNonLiveStripeEvent({ livemode: true, allowTestEvents: false })).toBe(false);
  });
});
