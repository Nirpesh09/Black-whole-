import { expect, it, vi } from "vitest";

const read = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    rpc: vi.fn(),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: read }) }) }),
  },
}));
vi.mock("@/lib/ai-gateway.server", () => ({
  getCoarenaKey: vi.fn(),
  getCoarenaKeyCount: vi.fn(),
  availableCoarenaKeyIndices: vi.fn(),
  markCoarenaKeyExhausted: vi.fn(),
}));
import { getFableBalance } from "../fable-limit.server";

it("reads one consistent balance and does not grant a fresh allowance on a failed read", async () => {
  read.mockResolvedValueOnce({ data: { fable_purchased_usd_microcents: 600_000 }, error: null });
  expect(await getFableBalance("test-user")).toEqual({
    spent: 0,
    purchased: 600_000,
    limit: 2_600_000,
  });
  expect(read).toHaveBeenCalledTimes(1);
  read.mockResolvedValueOnce({ data: null, error: { message: "offline" } });
  await expect(getFableBalance("test-user")).rejects.toThrow("Could not read the Fable balance");
});
