// Regression tests for the 2026-12-04 Normal Agent capacity failure
// ("Spider-Verse Showcase"): the run kept dying with
// "The AI service is temporarily out of capacity" in the log and
// "Agent chat failed, try again later." in chat, including on a tiny
// "Plan only" request that changes no files.
//
// Root causes, all reproduced here at the pure-module level:
//   1. Capacity kinds (402 "credits", 429 "rate_limit"/"exhausted") mapped
//      to failKind "other", so the hard-rejection re-selection (which only
//      fires for auth/request) never ran: the run died after its first 3
//      picks instead of walking the remaining healthy providers.
//   2. Capacity classification was fragile: a 402 whose status was lost
//      in the SDK wrapper, or phrased "Insufficient credits" /
//      "insufficient_quota" / "out of credits", fell through to kind
//      "unknown" — the generic message AND (not transient) an immediate
//      run death with no drain retry at all. There was no 5xx branch:
//      a 503 "overloaded" was "unknown" too.
//   3. When every provider was at capacity, selection returned
//      noHealthyProvider and build-chat answered a bare 503, which the
//      drain threw as "Agent request failed (503)" — the run died
//      instead of waiting and retrying with backoff.
//   4. A round that ended on a transient provider failure counted as a
//      no-progress round ("This round ran no commands and changed no
//      files (1/2)"), blaming the agent for stalling when the providers
//      never answered.

import { describe, expect, it } from "vitest";
import { describeAiError, isTransientAiFailure } from "../ai-errors";
import {
  FAILURE_STALE_MS,
  rankProviders,
  selectBestProvider,
  type ProviderCandidateInput,
  type ProviderHealthInput,
} from "../best-provider.server";
import { nextNoProgressRounds, shouldStopForNoProgress } from "../run-health";

const NOW = 1_796_200_000_000;

function candidate(
  id: string,
  overrides: Partial<ProviderCandidateInput> = {},
): ProviderCandidateInput {
  return { id, configured: true, supportsStructuredOutputs: true, coolingDown: false, ...overrides };
}

function capacityFailed(ageMs: number): ProviderHealthInput {
  return { ok: false, ms: 0, at: NOW - ageMs, okStreak: 0, failStreak: 1, failKind: "capacity" };
}

function healthy(ms: number): ProviderHealthInput {
  return { ok: true, ms, at: NOW - 60_000, okStreak: 3, failStreak: 0 };
}

describe("describeAiError — capacity classification", () => {
  it("maps a 402 with status to credits (capacity message)", () => {
    const f = describeAiError({ statusCode: 402, message: "Payment Required" });
    expect(f.kind).toBe("credits");
    expect(f.message).toBe(
      "The AI service is temporarily out of capacity, so the run stopped before generating. Please try again in a little while.",
    );
  });

  it("maps a 402 whose status was lost but text says 'Insufficient credits' to credits, not unknown", () => {
    const f = describeAiError(new Error("Insufficient credits. Add more credits to continue."));
    expect(f.kind).toBe("credits");
    expect(f.message).not.toBe("Agent chat failed, try again later.");
  });

  it("maps a lost-status 'insufficient_quota' to credits, not unknown", () => {
    const f = describeAiError(new Error("insufficient_quota: you exceeded your current quota"));
    expect(f.kind).toBe("credits");
  });

  it("maps a lost-status 'out of credits' to credits, not unknown", () => {
    const f = describeAiError(new Error("You are out of credits for this model"));
    expect(f.kind).toBe("credits");
  });

  it("maps a lost-status daily-limit message to exhausted", () => {
    const f = describeAiError(new Error("daily limit reached for this key"));
    expect(f.kind).toBe("exhausted");
    expect(f.message).toBe(
      "The AI service has reached its daily usage limit. Please try again after the limit resets.",
    );
  });

  it("maps a 503 overload to rate_limit, not unknown", () => {
    const f = describeAiError({ statusCode: 503, message: "Service Unavailable" });
    expect(f.kind).toBe("rate_limit");
    expect(f.message).toBe("The AI service is busy right now. Wait a moment and try again.");
  });

  it("maps a lost-status 'model is overloaded' to rate_limit, not unknown", () => {
    const f = describeAiError(new Error("The model is overloaded, please try again later"));
    expect(f.kind).toBe("rate_limit");
  });

  it("maps a 500 to rate_limit, not unknown", () => {
    const f = describeAiError({ statusCode: 500, message: "Internal Server Error" });
    expect(f.kind).toBe("rate_limit");
  });

  it("keeps a plain 429 as rate_limit (not exhausted)", () => {
    const f = describeAiError({ statusCode: 429, message: "Rate limit exceeded, try again in 30s" });
    expect(f.kind).toBe("rate_limit");
  });
});

describe("isTransientAiFailure — capacity is transient, exhaustion is not", () => {
  it("treats credits and rate_limit as transient (drain retries them)", () => {
    expect(isTransientAiFailure({ kind: "credits" })).toBe(true);
    expect(isTransientAiFailure({ kind: "rate_limit" })).toBe(true);
    expect(isTransientAiFailure({ kind: "rate_limit", status: 503 })).toBe(true);
  });

  it("treats a daily-quota exhaustion as NOT transient (retrying is pointless until reset)", () => {
    expect(isTransientAiFailure({ kind: "exhausted" })).toBe(false);
  });

  it("treats an unclassified 5xx as transient via status", () => {
    expect(isTransientAiFailure({ kind: "unknown", status: 503 })).toBe(true);
  });
});

describe("capacity failures demote briefly, then recover", () => {
  it("a capacity-failed provider is not selectable within 10 minutes", () => {
    const ranked = rankProviders(
      [candidate("dry-pool"), candidate("backup")],
      { "dry-pool": capacityFailed(60_000) },
      "build",
      NOW,
    );
    expect(ranked.find((r) => r.id === "dry-pool")?.selectable).toBe(false);
    expect(ranked.find((r) => r.id === "backup")?.selectable).toBe(true);
  });

  it("a capacity failure goes stale after 10 minutes (provider is retryable again)", () => {
    const ranked = rankProviders(
      [candidate("dry-pool")],
      { "dry-pool": capacityFailed(FAILURE_STALE_MS + 1_000) },
      "build",
      NOW,
    );
    expect(ranked.find((r) => r.id === "dry-pool")?.selectable).toBe(true);
    expect(ranked.find((r) => r.id === "dry-pool")?.tier).toBe("unknown");
  });

  it("selection skips the capacity-failed best and picks a different provider", () => {
    const sel = selectBestProvider({
      routeClass: "build",
      candidates: [candidate("dry-pool"), candidate("backup"), candidate("third")],
      health: { "dry-pool": capacityFailed(60_000), backup: healthy(300) },
      now: NOW,
    });
    expect(sel.best).toBe("backup");
    expect(sel.attempts).not.toContain("dry-pool");
  });

  it("all providers at capacity reports noHealthyProvider (the drain retries this, it is not a generic failure)", () => {
    const sel = selectBestProvider({
      routeClass: "build",
      candidates: [candidate("a"), candidate("b"), candidate("c")],
      health: {
        a: capacityFailed(60_000),
        b: capacityFailed(120_000),
        c: capacityFailed(180_000),
      },
      now: NOW,
    });
    expect(sel.noHealthyProvider).toBe(true);
    expect(sel.attempts).toEqual([]);
  });
});

describe("nextNoProgressRounds — capacity rounds are failed rounds, not silent ones", () => {
  it("a silent round increments the counter", () => {
    expect(
      nextNoProgressRounds({ actions: 0, files: 0, commands: 0, transientFailure: false, current: 0 }),
    ).toBe(1);
    expect(
      nextNoProgressRounds({ actions: 0, files: 0, commands: 0, transientFailure: false, current: 1 }),
    ).toBe(2);
  });

  it("two silent rounds stop the run", () => {
    expect(shouldStopForNoProgress(2)).toBe(true);
  });

  it("a round that did real work resets the counter", () => {
    expect(
      nextNoProgressRounds({ actions: 2, files: 1, commands: 0, transientFailure: false, current: 1 }),
    ).toBe(0);
  });

  it("a capacity round pauses the counter instead of consuming the budget", () => {
    // The Spider-Verse failure: a capacity round showed up as
    // "This round ran no commands and changed no files (1/2)" even
    // though the provider never answered. A capacity round must not
    // consume the budget — but the old rule RESET it to 0, so a silent
    // round (1/2) followed by a capacity round went back to 0 and the
    // next silent round showed (1/2) again forever (2026-12-05 Max live
    // test: 15 minutes of looping, never (2/2)). Pausing keeps the
    // Spider-Verse fix while letting the next silent round stop the run.
    expect(
      nextNoProgressRounds({ actions: 0, files: 0, commands: 0, transientFailure: true, current: 1 }),
    ).toBe(1);
  });

  it("a capacity round after a silent round does not consume the budget — the next silent round stops the run", () => {
    const afterSilent = nextNoProgressRounds({
      actions: 0,
      files: 0,
      commands: 0,
      transientFailure: false,
      current: 0,
    });
    expect(afterSilent).toBe(1);
    const afterCapacity = nextNoProgressRounds({
      actions: 0,
      files: 0,
      commands: 0,
      transientFailure: true,
      current: afterSilent,
    });
    expect(afterCapacity).toBe(1);
    expect(shouldStopForNoProgress(afterCapacity)).toBe(false);
    const afterSilentAgain = nextNoProgressRounds({
      actions: 0,
      files: 0,
      commands: 0,
      transientFailure: false,
      current: afterCapacity,
    });
    expect(afterSilentAgain).toBe(2);
    expect(shouldStopForNoProgress(afterSilentAgain)).toBe(true);
  });
});
