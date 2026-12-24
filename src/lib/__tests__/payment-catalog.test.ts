import { describe, expect, it } from "vitest";
import { PAYMENT_PRODUCTS, targetForPrice, planChangeMode, paidThrough } from "../payment-catalog";
import { CREDIT_PACKS, packPriceLabel } from "../credit-packs";
import { WARP_PLANS } from "../plans";

describe("customer purchase rules", () => {
  it("shows Fable pack prices in the currency checkout charges", () => {
    expect(packPriceLabel(CREDIT_PACKS.fable_2)).toBe("₹180");
    expect(packPriceLabel(CREDIT_PACKS.fable_5)).toBe("₹450");
    expect(packPriceLabel(CREDIT_PACKS.fable_10)).toBe("₹900");
  });
  it("charges the existing Pro and Premium rupee prices", () => {
    expect(PAYMENT_PRODUCTS.pro.amount).toBe(79900);
    expect(PAYMENT_PRODUCTS.premium.amount).toBe(149900);
    for (const id of ["pro", "premium"] as const) {
      expect(PAYMENT_PRODUCTS[id].amount).toBe(WARP_PLANS.find((plan) => plan.id === id)?.inrPaise);
    }
  });
  it("keeps the existing monthly credit benefits", () => {
    expect(PAYMENT_PRODUCTS.pro.credits).toBe(300);
    expect(PAYMENT_PRODUCTS.premium.credits).toBe(1000);
    expect(PAYMENT_PRODUCTS.credit_pack.credits).toBe(300);
  });
  it("upgrades immediately with prorating", () => {
    expect(planChangeMode("pro", "premium")).toBe("prorated_immediately");
  });
  it("downgrades without a charge today", () => {
    expect(planChangeMode("premium", "pro")).toBe("do_not_bill");
  });
  it("keeps cancelled access to the end of the paid period, then stops", () => {
    const end = "2027-01-01T00:00:00Z";
    expect(paidThrough("canceled", end, Date.parse(end) - 1)).toBe(true);
    expect(paidThrough("canceled", end, Date.parse(end))).toBe(false);
    expect(paidThrough("canceled", null)).toBe(false);
  });
  it("recognizes only our product prices, not arbitrary provider ids", () => {
    expect(targetForPrice("pro_monthly")).toBe("pro");
    expect(targetForPrice("premium_monthly")).toBe("premium");
    expect(targetForPrice("pri_unrelated")).toBe(null);
    expect(targetForPrice("normal_2")).toBe(null);
  });
});
