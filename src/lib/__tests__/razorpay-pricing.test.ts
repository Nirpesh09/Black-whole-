import { describe, expect, it } from "vitest";
import { checkoutPlanAmount } from "../razorpay-pricing.server";

describe("public and checkout plan amounts", () => {
  it("keeps the existing default INR amounts in paise", () => {
    expect(checkoutPlanAmount("pro", {})).toBe(79_900);
    expect(checkoutPlanAmount("premium", {})).toBe(149_900);
  });

  it("uses only the matching configured amount for each paid plan", () => {
    const env = { RAZORPAY_PRICE_PRO: "80499", RAZORPAY_PRICE_CREDIT_PACK: "1000" };
    expect(checkoutPlanAmount("pro", env)).toBe(80_499);
    expect(checkoutPlanAmount("premium", env)).toBe(149_900);
  });
});
