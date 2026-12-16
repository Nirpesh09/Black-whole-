import { describe, expect, it } from "vitest";
import { COMPETITOR_TOOLS, usdToInr } from "@/lib/competitor-pricing";
import { planById } from "@/lib/plans";

describe("pricing comparison", () => {
  it("charges ₹799 for Pro, the price the comparison shows", () => {
    expect(planById("pro").inr).toBe(799);
  });

  it("keeps Black Whole Pro below every compared tool's monthly rupee price", () => {
    for (const tool of COMPETITOR_TOOLS) {
      expect(usdToInr(tool.usdPerMonth)).toBeGreaterThan(planById("pro").inr);
    }
  });
});
