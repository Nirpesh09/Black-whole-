import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useCheckout } from "./useCheckout";

const mock = vi.hoisted(() => ({
  request: vi.fn(),
  load: vi.fn(),
  secondaryCheckout: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));

vi.mock("@/lib/browser-session", () => ({
  getBrowserSession: async () => ({ user: { id: "fixture" } }),
}));
vi.mock("@/lib/auth-fetch", () => ({ authFetch: mock.request }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: mock.secondaryCheckout } },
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
