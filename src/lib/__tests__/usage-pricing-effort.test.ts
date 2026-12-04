import { describe, expect, it } from "vitest";
import { priceSteps } from "../usage-pricing";

describe("priceSteps with reasoning levels", () => {
  it("prices thinking tokens at 1 credit per 1000", () => {
    const priced = priceSteps({ thinkingTokens: 5000 }, "standard", "premium", "max");
    expect(priced.breakdown.thinkingTokens).toBe(5);
  });

  it("a Max one-liner never costs more than 15 in total", () => {
    // A one-line prompt on Max: the thinking pass did the work, nothing else.
    // Reserve for a build run is 2; the meter may add at most 13 more.
    const priced = priceSteps({ thinkingTokens: 5000 }, "micro", "premium", "max", 2);
    expect(priced.units).toBeLessThanOrEqual(13);
    expect(priced.units).toBeGreaterThan(0);
  });

  it("a big Max task caps at 115 in total", () => {
    const priced = priceSteps(
      { filesWritten: 50, commandsRun: 40, thinkingTokens: 20000 },
      "deep",
      "premium",
      "max",
      2,
    );
    expect(priced.units).toBeLessThanOrEqual(113); // 115 total - 2 reserved
    expect(priced.units).toBeGreaterThan(0);
  });

  it("a realistic big Max build costs real usage, well under the cap", () => {
    const priced = priceSteps(
      { filesWritten: 7, commandsRun: 3, thinkingTokens: 2000 },
      "heavy",
      "premium",
      "max",
      2,
    );
    // raw 7 + 3.6 + 2 = 12.6, tier weight 1.6 -> ~20 metered, 22 total.
    expect(priced.units).toBe(20);
  });

  it("Low caps a small prompt at 2 in total", () => {
    const priced = priceSteps({ filesWritten: 10 }, "micro", "premium", "standard", 1);
    expect(priced.units).toBeLessThanOrEqual(1); // 2 total - 1 reserved
  });

  it("Low caps a big task at 10 in total", () => {
    const priced = priceSteps({ filesWritten: 50 }, "deep", "premium", "standard", 4);
    expect(priced.units).toBeLessThanOrEqual(6); // 10 total - 4 reserved
  });

  it("Medium caps at 5 small / 30 big in total", () => {
    const small = priceSteps({ filesWritten: 50 }, "micro", "premium", "deep", 1);
    expect(small.units).toBeLessThanOrEqual(4);
    const big = priceSteps({ filesWritten: 50 }, "deep", "premium", "deep", 4);
    expect(big.units).toBeLessThanOrEqual(26);
  });

  it("High caps at 10 small / 65 big in total", () => {
    const small = priceSteps({ filesWritten: 50 }, "micro", "premium", "expert", 1);
    expect(small.units).toBeLessThanOrEqual(9);
    const big = priceSteps({ filesWritten: 50 }, "deep", "premium", "expert", 4);
    expect(big.units).toBeLessThanOrEqual(61);
  });

  it("the plan ceiling still bounds the cap (free plan, Max big)", () => {
    const priced = priceSteps(
      { filesWritten: 50, commandsRun: 40 },
      "deep",
      "free",
      "max",
      4,
    );
    expect(priced.units).toBeLessThanOrEqual(8); // free ceiling 12 - 4 reserved
  });

  it("Pro holds Max big below 115 at its own plan ceiling", () => {
    const priced = priceSteps(
      { filesWritten: 50, commandsRun: 40 },
      "deep",
      "pro",
      "max",
      4,
    );
    expect(priced.units).toBeLessThanOrEqual(66); // pro ceiling 70 - 4 reserved
  });

  it("a reserve already above the cap bills zero more", () => {
    const priced = priceSteps({ filesWritten: 5 }, "micro", "premium", "standard", 4);
    expect(priced.units).toBe(0);
  });

  it("defaults to the Low caps when no level is passed (backwards compatible)", () => {
    const priced = priceSteps({ filesWritten: 50 }, "micro", "premium");
    expect(priced.units).toBeLessThanOrEqual(2);
  });

  it("unknown level strings fall back to Low", () => {
    const priced = priceSteps({ filesWritten: 50 }, "micro", "premium", "turbo", 0);
    expect(priced.units).toBeLessThanOrEqual(2);
  });

  it("a run that did nothing still bills nothing", () => {
    expect(priceSteps({}, "standard", "premium", "max", 2).units).toBe(0);
  });
});
