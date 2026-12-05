// Capability levels (2026-12-04): the reasoning level also raises what the
// agent can DO — High/Max research first, test in a loop, and use the best
// AI available. Low/Medium stay normal. These tests pin the pure parts:
// the per-level config, the research query/format helpers, the provider
// capability preference, and the credit metering for the new work.

import { describe, expect, it } from "vitest";
import {
  capabilityConfig,
  buildResearchQueryPrompt,
  parseResearchQueries,
  formatResearchForSystem,
  capabilityBlock,
  type ResearchFinding,
} from "../reasoning-effort";
import {
  selectBestProvider,
  providerCapability,
  type ProviderCandidateInput,
  type ProviderHealthInput,
} from "../best-provider.server";
import { priceSteps } from "../usage-pricing";

describe("capabilityConfig — Low/Medium stay normal, High/Max are a different class", () => {
  it("Low and Medium do no research, keep the old budgets, prefer no capability", () => {
    for (const level of ["standard", "deep"] as const) {
      const c = capabilityConfig(level);
      expect(c.researchQueries).toBe(0);
      expect(c.maxRepairRounds).toBe(3);
      expect(c.maxContinuationRounds).toBe(3);
      expect(c.maxTotalNudges).toBe(6);
      expect(c.preferCapability).toBe(false);
    }
  });
  it("High researches (3 queries), repairs more, prefers the best model", () => {
    const c = capabilityConfig("expert");
    expect(c.researchQueries).toBe(3);
    expect(c.researchMaxResults).toBe(6);
    expect(c.maxRepairRounds).toBe(5);
    expect(c.maxContinuationRounds).toBe(5);
    expect(c.maxTotalNudges).toBe(8);
    expect(c.preferCapability).toBe(true);
  });
  it("Max researches deepest (6 queries), repairs most, prefers the best model", () => {
    const c = capabilityConfig("max");
    expect(c.researchQueries).toBe(6);
    expect(c.researchMaxResults).toBe(8);
    expect(c.maxRepairRounds).toBe(8);
    expect(c.maxContinuationRounds).toBe(6);
    expect(c.maxTotalNudges).toBe(10);
    expect(c.preferCapability).toBe(true);
  });
  it("budgets only grow with the level — never shrink", () => {
    const levels = ["standard", "deep", "expert", "max"] as const;
    const budgets = levels.map((l) => capabilityConfig(l));
    for (let i = 1; i < budgets.length; i++) {
      expect(budgets[i].maxRepairRounds).toBeGreaterThanOrEqual(budgets[i - 1].maxRepairRounds);
      expect(budgets[i].maxContinuationRounds).toBeGreaterThanOrEqual(
        budgets[i - 1].maxContinuationRounds,
      );
      expect(budgets[i].maxTotalNudges).toBeGreaterThanOrEqual(budgets[i - 1].maxTotalNudges);
    }
  });
});

describe("research query generation + parsing — never a guessed query", () => {
  it("the prompt asks for concrete, real-fact queries as JSON only", () => {
    const prompt = buildResearchQueryPrompt({
      prompt: "Build a Stripe checkout page with the latest API",
      thinking: "Need current Stripe API version and checkout docs.",
      maxQueries: 3,
    });
    expect(prompt).toContain("Stripe checkout");
    expect(prompt).toContain("3 web-search queries");
    expect(prompt).toContain("JSON array of strings ONLY");
  });
  it("parses a clean JSON array, dedupes, and caps at maxQueries", () => {
    const out = parseResearchQueries(
      `Here you go:\n["Stripe API version 2026", "stripe checkout docs", "Stripe API version 2026", "x", "extra query"]`,
      3,
    );
    expect(out).toEqual(["Stripe API version 2026", "stripe checkout docs", "extra query"]);
  });
  it("garbage, non-arrays, and empty input yield no queries — never invented", () => {
    expect(parseResearchQueries("no json here at all", 3)).toEqual([]);
    expect(parseResearchQueries('{"not": "an array"}', 3)).toEqual([]);
    expect(parseResearchQueries("", 3)).toEqual([]);
    expect(parseResearchQueries('["a", "b"]', 0)).toEqual([]);
  });
});

describe("formatResearchForSystem — real sources or an honest no-sources note", () => {
  const findings: ResearchFinding[] = [
    {
      query: "Stripe API version 2026",
      provider: "google",
      answer: "The current API version is 2026-01-01.",
      results: [
        {
          title: "Stripe API changelog",
          url: "https://docs.stripe.com/changelog",
          snippet: "API version 2026-01-01 released.",
        },
      ],
    },
  ];
  it("formats real findings with their real URLs", () => {
    const text = formatResearchForSystem(findings);
    expect(text).toContain("Stripe API changelog");
    expect(text).toContain("https://docs.stripe.com/changelog");
    expect(text).toContain("2026-01-01");
  });
  it("empty findings say plainly there are no sources — and invent none", () => {
    const text = formatResearchForSystem([]);
    expect(text).toContain("no live sources");
    expect(text).not.toContain("http");
    expect(text).toContain("Do NOT invent");
  });
});

describe("capabilityBlock — the run's contract on High/Max, nothing on Low/Medium", () => {
  it("is empty on Low/Medium", () => {
    expect(capabilityBlock("standard")).toBe("");
    expect(capabilityBlock("deep")).toBe("");
  });
  it("on High/Max it mandates research, no guessing, and the test loop", () => {
    for (const level of ["expert", "max"] as const) {
      const block = capabilityBlock(level);
      expect(block).toContain("web_search");
      expect(block).toContain("NOTHING GUESSED");
      expect(block).toContain("never invent");
      expect(block).toContain("TEST EVERYTHING IN A LOOP");
      expect(block).toContain("Only report \"done\" when the latest checks actually passed");
    }
    expect(capabilityBlock("max")).toContain("MAX");
    expect(capabilityBlock("max")).toContain("Research EVERYTHING");
  });
});

describe("providerCapability — a static ranking of model class", () => {
  it("frontier models score 3, strong models 2, light models 1", () => {
    expect(providerCapability("agentrouter")).toBe(3); // gpt-4o
    expect(providerCapability("apmix")).toBe(3); // claude-sonnet-4-6
    expect(providerCapability("mistral")).toBe(3); // mistral-large
    expect(providerCapability("groq")).toBe(2); // llama-3.3-70b
    expect(providerCapability("sambanova")).toBe(2); // gpt-oss-120b
    expect(providerCapability("pollinations")).toBe(1);
    expect(providerCapability("siliconflow")).toBe(1);
  });
  it("an unknown pool id never outranks a known strong one", () => {
    expect(providerCapability("some-future-pool")).toBe(1);
  });
});

const NOW = Date.now();
function candidate(id: string): ProviderCandidateInput {
  return { id, configured: true, supportsStructuredOutputs: true, coolingDown: false };
}
function healthy(ms: number): ProviderHealthInput {
  return { at: NOW - 60_000, ok: true, ms, okStreak: 3, failStreak: 0, toolCapable: true };
}
function failedCapacity(): ProviderHealthInput {
  return { at: NOW - 60_000, ok: false, ms: 0, okStreak: 0, failStreak: 1, failKind: "capacity" };
}

describe("selectBestProvider with preferCapability — High/Max use the best AI", () => {
  const candidates = [candidate("pollinations"), candidate("mistral"), candidate("agentrouter")];
  const health: Record<string, ProviderHealthInput> = {
    pollinations: healthy(100), // fast but light (capability 1)
    mistral: healthy(900), // slow but frontier (capability 3)
    agentrouter: healthy(500), // frontier (capability 3), faster than mistral
  };
  it("without the flag (Low/Medium): the fastest healthy provider wins", () => {
    const sel = selectBestProvider({ routeClass: "build", candidates, health });
    expect(sel.best).toBe("pollinations");
  });
  it("with the flag (High/Max): the strongest healthy provider wins over the fastest weak one", () => {
    const sel = selectBestProvider({
      routeClass: "build",
      candidates,
      health,
      preferCapability: true,
    });
    expect(sel.best).toBe("agentrouter");
    expect(sel.attempts[0]).toBe("agentrouter");
    expect(sel.reason).toContain("capability 3");
  });
  it("inside one capability tier, the faster provider still wins", () => {
    const sel = selectBestProvider({
      routeClass: "build",
      candidates: [candidate("mistral"), candidate("agentrouter")],
      health,
      preferCapability: true,
    });
    expect(sel.best).toBe("agentrouter"); // both capability 3, agentrouter is faster
  });
  it("a failed frontier model never beats a healthy weaker one, even on Max", () => {
    const sel = selectBestProvider({
      routeClass: "build",
      candidates,
      health: { ...health, mistral: failedCapacity(), agentrouter: failedCapacity() },
      preferCapability: true,
    });
    expect(sel.best).toBe("pollinations");
  });
  it("among unobserved providers, capability breaks the tie before input order", () => {
    const sel = selectBestProvider({
      routeClass: "build",
      candidates: [candidate("pollinations"), candidate("mistral")],
      health: {},
      preferCapability: true,
    });
    expect(sel.best).toBe("mistral");
    const plain = selectBestProvider({
      routeClass: "build",
      candidates: [candidate("pollinations"), candidate("mistral")],
      health: {},
    });
    expect(plain.best).toBe("pollinations");
  });
});

describe("credit metering for the research + test loop — real work, capped by level", () => {
  const heavyWork = {
    filesWritten: 5,
    commandsRun: 2,
    researchCalls: 6,
    verifyPasses: 3,
    repairPasses: 2,
    thinkingTokens: 5000,
  };
  it("Max prices research, verify and repair steps — and never exceeds the Max cap", () => {
    const priced = priceSteps(heavyWork, "deep", "premium", "max");
    expect(priced.breakdown.researchCalls).toBe(9); // 6 × 1.5
    expect(priced.breakdown.verifyPasses).toBe(9); // 3 × 3
    expect(priced.breakdown.repairPasses).toBe(12); // 2 × 6
    expect(priced.breakdown.thinkingTokens).toBe(5); // 5000 × 0.001
    expect(priced.units).toBeLessThanOrEqual(115); // Max big-task cap
    expect(priced.units).toBeGreaterThan(0);
  });
  it("the same work on Low costs the Low cap — the level cap always binds", () => {
    const priced = priceSteps(heavyWork, "micro", "free", "standard");
    expect(priced.units).toBeLessThanOrEqual(2); // Low small-task cap
  });
  it("no research, no charge for research — a run that never searched pays nothing for it", () => {
    const priced = priceSteps(
      { filesWritten: 1, researchCalls: 0, verifyPasses: 1, repairPasses: 0 },
      "standard",
      "free",
      "standard",
    );
    expect(priced.breakdown.researchCalls).toBeUndefined();
    expect(priced.breakdown.verifyPasses).toBe(3);
  });
});
