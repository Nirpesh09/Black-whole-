import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
const mocks = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: mocks.getUser } } }));
import { useSubscription } from "../useSubscription";
describe("subscription loading", () => {
  it("does not leave purchase controls stuck loading after an unavailable account check", async () => {
    mocks.getUser.mockRejectedValue(new Error("Account check unavailable"));
    const { result } = renderHook(() => useSubscription());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isPro).toBe(false);
    expect(result.current.isPremium).toBe(false);
    expect(result.current.subscription).toBe(null);
  });
  it("finishes loading for a signed-out visitor without granting a plan", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null } });
    const { result } = renderHook(() => useSubscription());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isPro).toBe(false);
  });
});
