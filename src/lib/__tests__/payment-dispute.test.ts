import { describe, it, expect, vi, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  dispute: vi.fn(),
  fetch: vi.fn(),
  prior: vi.fn(),
  revoke: vi.fn(),
  log: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (spec: unknown) => ({ options: spec }),
}));
vi.mock("../razorpay.server", () => ({
  verifyWebhookSignature: mocks.verify,
  razorpayRefusesTestKeys: () => false,
  fetchRazorpayDispute: mocks.dispute,
  fetchRazorpayPayment: mocks.fetch,
  findPaidTarget: mocks.prior,
  revokeRazorpayPayment: mocks.revoke,
  logPaymentEvent: mocks.log,
}));
import { Route } from "../../routes/api/razorpay-webhook";
const handler = (
  Route as unknown as {
    options: { server: { handlers: { POST: (ctx: { request: Request }) => Promise<Response> } } };
  }
).options.server.handlers.POST;
const send = (event = "payment.dispute.lost") =>
  handler({
    request: new Request("https://example.org/api/razorpay-webhook", {
      method: "POST",
      body: JSON.stringify({ event, payload: { dispute: { entity: { id: "disp_1" } } } }),
    }),
  });
const dispute = {
  id: "disp_1",
  payment_id: "pay_1",
  currency: "INR",
  amount_deducted: 10000,
  status: "lost",
};
describe("Razorpay disputed purchases (mock provider only)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.verify.mockReturnValue(true);
    mocks.dispute.mockResolvedValue(dispute);
    mocks.prior.mockResolvedValue({ userId: "u", target: "pro", amountPaise: 10000 });
    mocks.fetch.mockResolvedValue({ id: "pay_1", currency: "INR", amount: 10000 });
    mocks.revoke.mockResolvedValue({ revoked: true });
  });
  it("requires a verified loss for a previously fulfilled matching payment", async () => {
    expect((await send()).status).toBe(200);
    expect(mocks.revoke).toHaveBeenCalledWith({ userId: "u", target: "pro", paymentId: "pay_1" });
  });
  it("leaves pending, won, partial or unmatched purchases unchanged", async () => {
    await send("payment.dispute.created");
    mocks.dispute.mockResolvedValueOnce({ ...dispute, status: "won" });
    await send();
    mocks.dispute.mockResolvedValueOnce({ ...dispute, amount_deducted: 200 });
    await send();
    mocks.prior.mockResolvedValueOnce(null);
    expect((await send()).status).toBe(503);
    expect(mocks.revoke).not.toHaveBeenCalled();
  });
  it("refuses a bad signature and asks the provider to retry failed adjustments", async () => {
    mocks.verify.mockReturnValueOnce(false);
    expect((await send()).status).toBe(400);
    expect(mocks.dispute).not.toHaveBeenCalled();
    mocks.revoke.mockResolvedValueOnce({ revoked: false, reason: "revoke-failed" });
    expect((await send()).status).toBe(503);
  });
});
