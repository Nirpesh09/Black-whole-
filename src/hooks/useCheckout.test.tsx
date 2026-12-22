import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useCheckout } from "./useCheckout";

const mock = vi.hoisted(() => ({
  request: vi.fn(),
  load: vi.fn(),
  choosePayment: vi.fn(async () => "upi" as "upi" | "card" | null),
  secondaryCheckout: vi.fn(),
  openCard: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));

vi.mock("@/lib/browser-session", () => ({
  getBrowserSession: async () => ({ user: { id: "fixture" } }),
}));
vi.mock("@/lib/auth-fetch", () => ({ authFetch: mock.request }));
vi.mock("@/components/PaymentCheckoutProvider", () => ({
  usePaymentChoice: () => mock.choosePayment,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/payments.functions", () => ({ prepareCardCheckout: mock.secondaryCheckout }));
vi.mock("@/lib/paddle", () => ({
  initializePaddle: vi.fn(),
  getPaddleEnvironment: () => "sandbox",
}));
vi.mock("@/hooks/useRazorpay", () => ({ loadRazorpayCheckout: mock.load }));
vi.mock("sonner", () => ({ toast: { error: mock.error, success: mock.success } }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("does not open a different checkout if the selected gateway is unavailable", async () => {
  mock.request.mockResolvedValueOnce(new Response(null, { status: 503 }));
  const { result } = renderHook(() => useCheckout());
  await act(async () => {
    await result.current.startCheckout("pro");
  });
  expect(mock.request).toHaveBeenCalledOnce();
  expect(mock.load).not.toHaveBeenCalled();
  expect(mock.secondaryCheckout).not.toHaveBeenCalled();
  expect(mock.error).toHaveBeenCalledWith(expect.stringContaining("temporarily unavailable"));
  expect(result.current.loading).toBe(false);
  expect(result.current.pending).toBeNull();
});

it("returns to the page without starting a second order after dismissal", async () => {
  mock.request.mockResolvedValueOnce(Response.json({ orderId: "fixture", keyId: "public" }));
  vi.stubGlobal(
    "Razorpay",
    class {
      constructor(private options: { modal: { ondismiss: () => void } }) {}
      on = vi.fn();
      open() {
        this.options.modal.ondismiss();
      }
    },
  );
  const { result } = renderHook(() => useCheckout());
  await act(async () => {
    await result.current.startCheckout("premium");
  });
  expect(mock.request).toHaveBeenCalledOnce();
  expect(mock.load).toHaveBeenCalledOnce();
  expect(mock.secondaryCheckout).not.toHaveBeenCalled();
  expect(mock.error).not.toHaveBeenCalled();
  expect(mock.success).not.toHaveBeenCalled();
  expect(result.current.pending).toBeNull();
});

it("cancels the choice without creating a payment", async () => {
  mock.choosePayment.mockResolvedValueOnce(null);
  const { result } = renderHook(() => useCheckout());
  await act(async () => {
    await result.current.startCheckout("premium");
  });
  expect(mock.request).not.toHaveBeenCalled();
  expect(mock.secondaryCheckout).not.toHaveBeenCalled();
  expect(mock.error).not.toHaveBeenCalled();
  expect(result.current.pending).toBeNull();
});

it("opens only the selected card checkout with the server price", async () => {
  mock.choosePayment.mockResolvedValueOnce("card");
  mock.secondaryCheckout.mockResolvedValueOnce({ priceId: "server-price", userId: "fixture" });
  vi.stubGlobal("Paddle", { Checkout: { open: mock.openCard } });
  const { result } = renderHook(() => useCheckout());
  await act(async () => {
    await result.current.startCheckout("pro");
  });
  expect(mock.request).not.toHaveBeenCalled();
  expect(mock.secondaryCheckout).toHaveBeenCalledOnce();
  expect(mock.openCard).toHaveBeenCalledWith(
    expect.objectContaining({
      items: [{ priceId: "server-price", quantity: 1 }],
      customData: { userId: "fixture" },
    }),
  );
  expect(mock.error).not.toHaveBeenCalled();
  expect(result.current.pending).toBeNull();
});
