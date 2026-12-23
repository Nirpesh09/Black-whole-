import { describe, expect, it } from "vitest";
import { fableBalance } from "../fable-balance";

const month = "2026-12";
const account = {
  fable_period: month,
  fable_usd_microcents: 3_000_000,
  fable_purchased_usd_microcents: 1_000_000,
};

describe("Fable monthly allowance", () => {
  it("does not count a used top-up twice", () => {
    const result = fableBalance(account, month);
    expect(result.limit).toBe(4_000_000);
    expect(result.limit - result.spent).toBe(1_000_000);
  });

  it("rolls over unused purchased credit, with a fresh base", () => {
    expect(fableBalance(account, "2027-01")).toEqual({
      spent: 0,
      purchased: 1_000_000,
      limit: 3_000_000,
    });
  });

  it("keeps the base allowance for new accounts and caps exhausted accounts", () => {
    expect(fableBalance(null, month).limit).toBe(2_000_000);
    const exhausted = fableBalance({ ...account, fable_purchased_usd_microcents: 0 }, month);
    expect(exhausted.spent).toBe(exhausted.limit);
  });
});
