import { describe, expect, it } from "vitest";
import {
  MAX_BEST_PROVIDER_ATTEMPTS,
  NO_HEALTHY_PROVIDER_MESSAGE,
  rankProviders,
  routeNeedsToolCalls,
  selectBestProvider,
  type ProviderCandidateInput,
  type ProviderHealthInput,
} from "../best-provider.server";

const NOW = 1_796_200_000_000;

function candidate(
  id: string,
  overrides: Partial<ProviderCandidateInput> = {},
): ProviderCandidateInput {
  return { id, configured: true, supportsStructuredOutputs: true, coolingDown: false, ...overrides };
}

function healthy(ms: number, extra: Partial<ProviderHealthInput> = {}): ProviderHealthInput {
  return { ok: true, ms, at: NOW - 60_000, okStreak: 3, failStreak: 0, ...extra };
}

function failed(extra: Partial<ProviderHealthInput> = {}): ProviderHealthInput {
  return { ok: false, ms: 0, at: NOW - 60_000, okStreak: 0, failStreak: 2, ...extra };
}

describe("routeNeedsToolCalls", () => {
  it("requires tools for build/edit/deep, not for ask/game", () => {
    expect(routeNeedsToolCalls("build")).toBe(true);
    expect(routeNeedsToolCalls("edit")).toBe(true);
    expect(routeNeedsToolCalls("deep")).toBe(true);
    expect(routeNeedsToolCalls("ask")).toBe(false);
    expect(routeNeedsToolCalls("game")).toBe(false);
  });
});

describe("rankProviders", () => {
  it("orders healthy before unknown before failed before cooling-down", () => {
    const ranked = rankProviders(
      [
        candidate("cooling", { coolingDown: true }),
        candidate("failed-one"),
        candidate("unknown-one"),
        candidate("healthy-slow"),
        candidate("healthy-fast"),
      ],
      {
        "failed-one": failed(),
        "healthy-slow": healthy(900),
        "healthy-fast": healthy(200),
      },
      "build",
      NOW,
    ).map((r) => r.id);
    expect(ranked[0]).toBe("healthy-fast");
    expect(ranked[1]).toBe("healthy-slow");
    expect(ranked[2]).toBe("unknown-one");
    expect(ranked[3]).toBe("failed-one");
    expect(ranked[4]).toBe("cooling");
  });

  it("excludes cooling-down providers from selection", () => {
    const ranked = rankProviders(
      [candidate("cooling", { coolingDown: true }), candidate("unknown-one")],
      {},
      "build",
      NOW,
    );
    expect(ranked.find((r) => r.id === "cooling")).toMatchObject({
      tier: "cooling-down",
      selectable: false,
    });
    expect(ranked.find((r) => r.id === "unknown-one")?.selectable).toBe(true);
  });

  it("prefers a tool-proven healthy provider over an untested healthy one", () => {
    const ranked = rankProviders(
      [candidate("untested"), candidate("proven")],
      {
        untested: healthy(100),
        proven: healthy(800, { toolCapable: true }),
      },
      "build",
      NOW,
    );
    expect(ranked.map((r) => r.id)).toEqual(["proven", "untested"]);
  });

  it("excludes providers without structured-output support from build, not from ask", () => {
    const pools = [
      candidate("sambanova", { supportsStructuredOutputs: false }),
      candidate("scaleway"),
    ];
    const build = rankProviders(pools, {}, "build", NOW);
    expect(build.find((r) => r.id === "sambanova")).toMatchObject({
      tier: "unsupported",
      selectable: false,
    });
    const ask = rankProviders(pools, {}, "ask", NOW);
    expect(ask.find((r) => r.id === "sambanova")?.selectable).toBe(true);
  });

  it("excludes a provider proven to answer without tool calls from build, not from ask", () => {
    const pools = [candidate("chatty")];
    const health = { chatty: healthy(100, { toolCapable: false }) };
    expect(rankProviders(pools, health, "build", NOW)[0]).toMatchObject({
      tier: "failed",
      selectable: false,
    });
    expect(rankProviders(pools, health, "ask", NOW)[0]?.selectable).toBe(true);
  });

  it("treats a stale failure as unknown again so a recovered provider is retried", () => {
    const ranked = rankProviders(
      [candidate("recovered")],
      { recovered: failed({ at: NOW - 11 * 60_000 }) },
      "build",
      NOW,
    );
    expect(ranked[0]).toMatchObject({ tier: "unknown", selectable: true });
  });

  it("excludes unconfigured providers", () => {
    const ranked = rankProviders(
      [candidate("nokey", { configured: false }), candidate("has-key")],
      {},
      "build",
      NOW,
    );
    expect(ranked.find((r) => r.id === "nokey")).toMatchObject({
      tier: "not-configured",
      selectable: false,
    });
  });
});

describe("selectBestProvider", () => {
  it("picks one best provider plus healthy backups, capped at 3 attempts", () => {
    const sel = selectBestProvider({
      routeClass: "build",
      candidates: [
        candidate("slow"),
        candidate("fast"),
        candidate("mid"),
        candidate("fourth"),
        candidate("fifth"),
      ],
      health: {
        slow: healthy(900),
        fast: healthy(100),
        mid: healthy(400),
        fourth: healthy(500),
        fifth: healthy(600),
      },
      now: NOW,
    });
    expect(sel.best).toBe("fast");
    expect(sel.attempts).toEqual(["fast", "mid", "fourth"]);
    expect(sel.attempts.length).toBeLessThanOrEqual(MAX_BEST_PROVIDER_ATTEMPTS);
    expect(sel.noHealthyProvider).toBe(false);
  });

  it("returns no healthy provider when nothing is selectable", () => {
    const sel = selectBestProvider({
      routeClass: "build",
      candidates: [
        candidate("down", { coolingDown: true }),
        candidate("dead"),
      ],
      health: { dead: failed() },
      now: NOW,
    });
    expect(sel.best).toBeNull();
    expect(sel.attempts).toEqual([]);
    expect(sel.noHealthyProvider).toBe(true);
    expect(NO_HEALTHY_PROVIDER_MESSAGE).toContain("No healthy AI provider");
  });

  it("still picks an unknown provider on a cold worker with no health at all", () => {
    const sel = selectBestProvider({
      routeClass: "build",
      candidates: [candidate("sambanova", { supportsStructuredOutputs: false }), candidate("scaleway")],
      health: {},
      now: NOW,
    });
    expect(sel.best).toBe("scaleway");
    expect(sel.noHealthyProvider).toBe(false);
  });
});
