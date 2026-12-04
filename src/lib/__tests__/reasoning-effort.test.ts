import { describe, expect, it } from "vitest";
import {
  MAX_THINKING_CHARS,
  REASONING_CREDIT_CAPS,
  REASONING_LEVELS,
  buildThinkingPrompt,
  buildThinkingSystem,
  normalizeReasoningLevel,
  reasoningCreditCap,
  taskSizeForTier,
} from "../reasoning-effort";

describe("normalizeReasoningLevel", () => {
  it("passes all four levels through", () => {
    expect(normalizeReasoningLevel("standard")).toBe("standard");
    expect(normalizeReasoningLevel("deep")).toBe("deep");
    expect(normalizeReasoningLevel("expert")).toBe("expert");
    expect(normalizeReasoningLevel("max")).toBe("max");
  });
  it("falls back to standard for anything else", () => {
    expect(normalizeReasoningLevel("MAX")).toBe("standard");
    expect(normalizeReasoningLevel("high")).toBe("standard");
    expect(normalizeReasoningLevel(null)).toBe("standard");
    expect(normalizeReasoningLevel(undefined)).toBe("standard");
    expect(normalizeReasoningLevel(42)).toBe("standard");
  });
});

describe("REASONING_LEVELS depth ladder", () => {
  it("native effort rises with the level — and Max is the strongest, not the weakest", () => {
    expect(REASONING_LEVELS.standard.nativeEffort).toBe("low");
    expect(REASONING_LEVELS.deep.nativeEffort).toBe("medium");
    expect(REASONING_LEVELS.expert.nativeEffort).toBe("high");
    expect(REASONING_LEVELS.max.nativeEffort).toBe("high");
  });
  it("thinking budgets rise with the level", () => {
    const b = REASONING_LEVELS;
    expect(b.standard.thinkingBudget).toBe(1024);
    expect(b.deep.thinkingBudget).toBe(4096);
    expect(b.expert.thinkingBudget).toBe(8192);
    expect(b.max.thinkingBudget).toBe(16384);
    expect(b.standard.thinkingBudget < b.deep.thinkingBudget).toBe(true);
    expect(b.deep.thinkingBudget < b.expert.thinkingBudget).toBe(true);
    expect(b.expert.thinkingBudget < b.max.thinkingBudget).toBe(true);
  });
  it("explicit thinking output caps rise with the level", () => {
    const t = REASONING_LEVELS;
    expect(t.standard.thinkingMaxTokens).toBe(400);
    expect(t.deep.thinkingMaxTokens).toBe(1200);
    expect(t.expert.thinkingMaxTokens).toBe(2500);
    expect(t.max.thinkingMaxTokens).toBe(5000);
  });
  it("labels read Low / Medium / High / Max", () => {
    expect(REASONING_LEVELS.standard.label).toBe("Low");
    expect(REASONING_LEVELS.deep.label).toBe("Medium");
    expect(REASONING_LEVELS.expert.label).toBe("High");
    expect(REASONING_LEVELS.max.label).toBe("Max");
  });
});

describe("thinking prompt", () => {
  it("Max system prompt demands multi-angle analysis", () => {
    const sys = buildThinkingSystem("max");
    expect(sys).toMatch(/several angles/i);
    expect(sys).toMatch(/alternatives/i);
    expect(sys).toMatch(/verify/i);
  });
  it("Low system prompt demands brevity", () => {
    expect(buildThinkingSystem("standard")).toMatch(/brief/i);
  });
  it("the prompt carries the user's request and level", () => {
    const p = buildThinkingPrompt({ level: "max", prompt: "Build me a coffee shop page" });
    expect(p).toContain("Build me a coffee shop page");
    expect(p).toContain("Max");
  });
  it("long prompts are truncated so the thinking call stays bounded", () => {
    const p = buildThinkingPrompt({ level: "standard", prompt: "x".repeat(9000) });
    expect(p.length).toBeLessThan(9000);
    expect(p).toContain("x".repeat(100));
  });
  it("resume prompts focus on what is still missing", () => {
    const p = buildThinkingPrompt({ level: "deep", prompt: "continue", isResume: true });
    expect(p).toMatch(/continuation/i);
  });
  it("plan mode notes that no files are written yet", () => {
    const p = buildThinkingPrompt({ level: "deep", prompt: "plan a shop", mode: "plan" });
    expect(p).toMatch(/plan only/i);
  });
});

describe("credit cap ladder", () => {
  it("Max caps are 15 (small) and 115 (big) — the numbers the user set", () => {
    expect(REASONING_CREDIT_CAPS.max).toEqual({ small: 15, big: 115 });
  });
  it("lower levels cap proportionally less", () => {
    expect(REASONING_CREDIT_CAPS.standard).toEqual({ small: 2, big: 10 });
    expect(REASONING_CREDIT_CAPS.deep).toEqual({ small: 5, big: 30 });
    expect(REASONING_CREDIT_CAPS.expert).toEqual({ small: 10, big: 65 });
  });
  it("caps rise with the level on both sizes", () => {
    const levels = ["standard", "deep", "expert", "max"] as const;
    for (const size of ["small", "big"] as const) {
      const caps = levels.map((l) => REASONING_CREDIT_CAPS[l][size]);
      expect(caps).toEqual([...caps].sort((a, b) => a - b));
    }
  });
  it("task size follows the prompt tier", () => {
    expect(taskSizeForTier("micro")).toBe("small");
    expect(taskSizeForTier("standard")).toBe("small");
    expect(taskSizeForTier("heavy")).toBe("big");
    expect(taskSizeForTier("deep")).toBe("big");
    expect(taskSizeForTier("unknown")).toBe("small");
  });
  it("reasoningCreditCap combines level and tier", () => {
    expect(reasoningCreditCap("max", "deep")).toBe(115);
    expect(reasoningCreditCap("max", "micro")).toBe(15);
    expect(reasoningCreditCap("standard", "heavy")).toBe(10);
    expect(reasoningCreditCap("deep", "standard")).toBe(5);
  });
  it("the thinking text cap stays inside the drain's reasoning cap", () => {
    expect(MAX_THINKING_CHARS).toBeLessThanOrEqual(24_000);
  });
});
