import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  role: vi.fn(),
  gateway: vi.fn(),
  subGet: vi.fn(),
  cancel: vi.fn(),
  portal: vi.fn(),
  preview: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { rpc: mocks.rpc, from: mocks.from },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("./staff.server", () => ({ getStaffRole: mocks.role }));
vi.mock("./paddle.server", () => ({
  gatewayFetch: mocks.gateway,
  getPaddleClient: () => ({
    subscriptions: {
      get: mocks.subGet,
      cancel: mocks.cancel,
      previewUpdate: mocks.preview,
      update: mocks.update,
    },
    customerPortalSessions: { create: mocks.portal },
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: "00000000-0000-4000-8000-000000000001" } },
        error: null,
      }),
    },
  }),
}));
vi.mock("./supabase-endpoint.server", () => ({
  configuredSupabasePair: () => ({ url: "https://example.test", key: "mock" }),
}));
vi.mock("./rate-limit-shared.server", () => ({ checkRateLimitShared: async () => ({ ok: true }) }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware() {
      return this;
    },
    inputValidator() {
      return this;
    },
    handler(handler: unknown) {
      return handler;
    },
  }),
}));

import { evaluatePurchaseReadiness, parsePaymentSchema } from "./payment-readiness";
import { purchaseReadiness, requireNoExistingPaidPlan } from "./payment-readiness.server";
import {
  prepareCardCheckout,
  cancelCardSubscription,
  openCardPortal,
  changeCardPlan,
} from "./payments.functions";
import { processPaymentEvent, resolvePrice } from "./paddle-billing.server";
import {
  createRazorpayOrder,
  fulfilRazorpayPayment,
  revokeRazorpayPayment,
} from "./razorpay.server";
import { Route as OrderRoute } from "../routes/api/razorpay-order";

const schema = {
  paddle_schema: true,
  razorpay_schema: true,
  paddle_sandbox_ready: true,
  razorpay_sandbox_ready: true,
  live_ready: true,
};
const owner = "00000000-0000-4000-8000-000000000001";
const context = { userId: owner, supabase: {} };
const invoke = (fn: unknown, data: unknown) =>
  (fn as (arg: { data: unknown; context: unknown }) => Promise<unknown>)({ data, context });
const card = {
  id: "sub_old",
  user_id: owner,
  environment: "live",
  customer_id: "ctm_old",
  price_id: "pri_old",
  plan: "pro",
  status: "active",
  current_period_end: "2099-01-01T00:00:00Z",
  cancel_at_period_end: false,
};
function queryResult(data: unknown, error: unknown = null) {
  const result = { data, error };
  const q = {
    select: () => q,
    eq: () => q,
    order: () => q,
    limit: () => q,
    maybeSingle: () => Promise.resolve(result),
    then: (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve),
  };
  return q;
}
function sandboxEnv() {
  vi.stubEnv("BW_PADDLE_SANDBOX_CHECKOUT", "1");
  vi.stubEnv("PADDLE_SANDBOX_API_KEY", "sandbox-placeholder");
  vi.stubEnv("PADDLE_LIVE_API_KEY", "live-placeholder");
  vi.stubEnv("PAYMENTS_SANDBOX_WEBHOOK_SECRET", "sandbox-placeholder-secret");
  vi.stubEnv("PAYMENTS_LIVE_WEBHOOK_SECRET", "live-placeholder-secret");
  vi.stubEnv("LOVABLE_API_KEY", "mock-only");
}
const validPrice = {
  id: "pri_mock",
  status: "active",
  import_meta: { external_id: "pro_monthly" },
  billing_cycle: { interval: "month", frequency: 1 },
  unit_price: { amount: "79900", currency_code: "INR" },
};
const event = {
  eventId: "evt_mock",
  eventType: "subscription.created",
  occurredAt: "2026-12-21",
  data: { id: "sub_mock", customerId: "ctm_mock", status: "active", customData: { userId: owner } },
};
const subscription = {
  id: "sub_mock",
  customerId: "ctm_mock",
  status: "active",
  customData: { userId: owner },
  items: [{ quantity: 1, price: { importMeta: { externalId: "pro_monthly" } } }],
  updatedAt: "2026-12-21",
  currentBillingPeriod: { endsAt: "2027-01-21" },
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.rpc.mockImplementation(async (fn: string) => ({
    data: fn === "bw_payment_readiness" ? schema : null,
    error: null,
  }));
  mocks.role.mockResolvedValue("owner");
  mocks.from.mockImplementation(() => queryResult([]));
  mocks.gateway.mockResolvedValue(
    new Response(JSON.stringify({ data: [validPrice] }), { status: 200 }),
  );
  mocks.subGet.mockResolvedValue(subscription);
  mocks.cancel.mockResolvedValue({});
  mocks.portal.mockResolvedValue({
    urls: { general: { overview: "https://example.test/portal" } },
  });
  vi.stubEnv("BW_PADDLE_SANDBOX_CHECKOUT", "");
});
afterEach(() => vi.unstubAllEnvs());
describe("payment safety gates", () => {
  it("fails closed for malformed or unavailable schema, and live even with every database flag true", async () => {
    expect(parsePaymentSchema({ paddle_schema: "true" }).paddle_schema).toBe(false);
    expect(
      evaluatePurchaseReadiness({
        environment: "live",
        schema,
        sandboxOwner: true,
        sandboxConfigured: true,
      }),
    ).toEqual({ card: false, upi: false });
    mocks.rpc.mockRejectedValue(new Error("no function"));
    expect(await purchaseReadiness("live", owner)).toEqual({ card: false, upi: false });
    expect(await purchaseReadiness("sandbox", owner)).toEqual({ card: false, upi: false });
  });
  it("does not contact either gateway for live purchase or plan upgrade", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network forbidden"));
    try {
      await expect(
        invoke(prepareCardCheckout, { target: "pro", environment: "live" }),
      ).rejects.toThrow("not available");
      await expect(
        invoke(changeCardPlan, { plan: "premium", confirmedAmount: "0", environment: "live" }),
      ).rejects.toThrow("not available");
      await expect(
        createRazorpayOrder({ target: "pro", environment: "live", userId: owner, receipt: "mock" }),
      ).rejects.toThrow("not available");
      expect(mocks.gateway).not.toHaveBeenCalled();
      expect(mocks.update).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });
  it("real order HTTP entry refuses both live and sandbox, invalid product and missing environment", async () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_live_placeholder");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "mock");
    const post = (
      OrderRoute.options as unknown as {
        server: { handlers: { POST: (arg: { request: Request }) => Promise<Response> } };
      }
    ).server.handlers.POST;
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network forbidden"));
    async function order(body: unknown) {
      return post({
        request: new Request("https://example.test/api/razorpay-order", {
          method: "POST",
          headers: { Authorization: "Bearer mock", "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      });
    }
    try {
      expect((await order({ target: "pro", environment: "live" })).status).toBe(503);
      expect((await order({ target: "pro", environment: "sandbox" })).status).toBe(503);
      expect((await order({ target: "invalid", environment: "live" })).status).toBe(400);
      expect((await order({ target: "pro" })).status).toBe(400);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });
  it("opens owner-only sandbox card readiness only with explicit distinct test config and never UPI", async () => {
    expect(await purchaseReadiness("sandbox", owner)).toEqual({ card: false, upi: false });
    sandboxEnv();
    expect(await purchaseReadiness("sandbox", owner)).toEqual({ card: true, upi: false });
    mocks.role.mockResolvedValue("admin");
    expect(await purchaseReadiness("sandbox", owner)).toEqual({ card: false, upi: false });
    mocks.role.mockResolvedValue("owner");
    vi.stubEnv("PADDLE_SANDBOX_API_KEY", "live-placeholder");
    expect(await purchaseReadiness("sandbox", owner)).toEqual({ card: false, upi: false });
  });
  it("refuses overlapping Card and UPI paid access and checks paid-plan reads fail closed", async () => {
    mocks.from.mockImplementation((name: string) =>
      queryResult(name === "paddle_subscriptions" ? [card] : null),
    );
    await expect(requireNoExistingPaidPlan(owner, "live")).rejects.toThrow("already");
    mocks.from.mockImplementation((name: string) =>
      queryResult(
        name === "paddle_subscriptions"
          ? []
          : { plan: "pro", status: "active", current_period_end: "2099-01-01" },
      ),
    );
    await expect(requireNoExistingPaidPlan(owner, "live")).rejects.toThrow("paid access");
    mocks.from.mockImplementation(() => queryResult(null, { message: "db unavailable" }));
    await expect(requireNoExistingPaidPlan(owner, "sandbox")).rejects.toThrow("verify");
  });
  it("allows only an exact sandbox price and rejects mismatched renewal terms", async () => {
    sandboxEnv();
    expect(await invoke(prepareCardCheckout, { target: "pro", environment: "sandbox" })).toEqual({
      priceId: "pri_mock",
      userId: owner,
    });
    expect(mocks.gateway).toHaveBeenCalledWith("sandbox", expect.stringContaining("pro_monthly"));
    mocks.gateway.mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [{ ...validPrice, billing_cycle: { interval: "year", frequency: 1 } }],
        }),
        { status: 200 },
      ),
    );
    await expect(resolvePrice("sandbox", "pro")).rejects.toThrow("renewal terms");
  });
  it("blocks unbound live events and never routes sandbox events as live", async () => {
    sandboxEnv();
    mocks.from.mockImplementation(() => queryResult(null));
    await expect(processPaymentEvent(event, "live")).rejects.toThrow("Unbound live");
    expect(mocks.rpc.mock.calls.some(([name]) => name === "bw_apply_paddle_event")).toBe(false);
    await processPaymentEvent(event, "sandbox");
    expect(mocks.rpc).toHaveBeenCalledWith(
      "bw_apply_paddle_event",
      expect.objectContaining({ p_environment: "sandbox", p_user_id: owner }),
    );
    mocks.role.mockResolvedValue("admin");
    await expect(processPaymentEvent(event, "sandbox")).rejects.toThrow("owner-only");
  });
  it("preserves existing live cancellation and portal access despite live purchases being locked", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "readiness unavailable" } });
    mocks.from.mockImplementation(() => queryResult([card]));
    await invoke(cancelCardSubscription, { environment: "live" });
    expect(mocks.cancel).toHaveBeenCalledWith(card.id, { effectiveFrom: "next_billing_period" });
    expect(await invoke(openCardPortal, { environment: "live" })).toEqual({
      url: "https://example.test/portal",
    });
    expect(mocks.portal).toHaveBeenCalledWith(card.customer_id, [card.id]);
  });
  it("refuses Razorpay test or unknown credentials from grant or revoke paths in development too", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_placeholder");
    expect(
      await fulfilRazorpayPayment({
        userId: owner,
        target: "pro",
        paymentId: "mock",
        amount: 79900,
      }),
    ).toEqual({ granted: false, reason: "non-live-credentials" });
    expect(
      await revokeRazorpayPayment({ userId: owner, target: "pro", paymentId: "mock" }),
    ).toEqual({ revoked: false, reason: "non-live-credentials" });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
