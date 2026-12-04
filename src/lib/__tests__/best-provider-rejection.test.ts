// Regression tests for the 2026-12-04 Normal Agent failure:
// three manual retries of a bike build all failed ("Agent chat failed" x2,
// then "The AI service rejected the request"), zero files written.
//
// Root causes, all reproduced here at the pure-module level:
//   1. A provider that rejected with 401/403 (bad key) was re-picked on
//      every retry — an auth failure only excluded it for 10 minutes in
//      per-isolate memory and was never persisted. It must now stay
//      excluded for 24h so the next run picks a different best.
//   2. A 400/422 rejection (provider refusing the request shape) fell
//      through to kind "unknown" — "Agent chat failed, try again later."
//      It must classify as a model/request failure, so the provider is
//      demoted and the run moves on to a backup.
//   3. A provider that answered prose but never called tools could be
//      re-picked for build runs once its failure went stale. It must stay
//      excluded from tool routes until something proves it can call tools.

import { describe, expect, it } from "vitest";
import { describeAiError } from "../ai-errors";
import {
  AUTH_FAILURE_STALE_MS,
  FAILURE_STALE_MS,
  rankProviders,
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

function authFailed(ageMs: number): ProviderHealthInput {
  return { ok: false, ms: 0, at: NOW - ageMs, okStreak: 0, failStreak: 2, failKind: "auth" };
}

function failed(ageMs: number): ProviderHealthInput {
  return { ok: false, ms: 0, at: NOW - ageMs, okStreak: 0, failStreak: 1 };
}

function healthy(ms: number): ProviderHealthInput {
  return { ok: true, ms, at: NOW - 60_000, okStreak: 3, failStreak: 0 };
}

describe("describeAiError — rejection classification", () => {
  it("maps 401 to auth ('The AI service rejected the request')", () => {
    const f = describeAiError({ statusCode: 401, message: "Unauthorized" });
    expect(f.kind).toBe("auth");
    expect(f.message).toBe(
      "The AI service rejected the request. Please try again — if it keeps happening, contact support.",
    );
  });

  it("maps 403 with 'invalid api key' text to auth", () => {
    const f = describeAiError({ status: 403, message: "invalid api key" });
    expect(f.kind).toBe("auth");
  });

  it("maps a 400 bad-request rejection to model, not unknown", () => {
    const f = describeAiError({ statusCode: 400, message: "Bad request: tools not supported" });
    expect(f.kind).toBe("model");
    expect(f.message).not.toBe("Agent chat failed, try again later.");
  });

  it("maps a 422 to model", () => {
    const f = describeAiError({ status: 422, message: "Unprocessable Entity" });
    expect(f.kind).toBe("model");
  });

  it("still falls through to unknown when nothing matches", () => {
    const f = describeAiError(new Error("socket hang up"));
    expect(f.kind).toBe("unknown");
    expect(f.message).toBe("Agent chat failed, try again later.");
  });
});

describe("auth failures stay excluded for 24h", () => {
  it("an auth-failed provider is not selectable within 24h", () => {
    const ranked = rankProviders(
      [candidate("dead-key"), candidate("backup")],
      { "dead-key": authFailed(60_000) },
      "build",
      NOW,
    );
    expect(ranked.find((r) => r.id === "dead-key")?.selectable).toBe(false);
    expect(ranked.find((r) => r.id === "backup")?.selectable).toBe(true);
  });

  it("the same auth failure is selectable again after 24h (key may have been re-issued)", () => {
    const ranked = rankProviders(
      [candidate("dead-key")],
      { "dead-key": authFailed(AUTH_FAILURE_STALE_MS + 1000) },
      "build",
      NOW,
    );
    expect(ranked.find((r) => r.id === "dead-key")?.selectable).toBe(true);
  });

  it("an ordinary failure is selectable again after 10 minutes (unchanged)", () => {
    const ranked = rankProviders(
      [candidate("flaky")],
      { flaky: failed(FAILURE_STALE_MS + 1000) },
      "build",
      NOW,
    );
    expect(ranked.find((r) => r.id === "flaky")?.selectable).toBe(true);
  });

  it("an ordinary recent failure is still excluded", () => {
    const ranked = rankProviders(
      [candidate("flaky")],
      { flaky: failed(60_000) },
      "build",
      NOW,
    );
    expect(ranked.find((r) => r.id === "flaky")?.selectable).toBe(false);
  });
});

describe("selection skips the dead provider and picks a backup", () => {
  it("the next run picks a different best after an auth failure (the reported bug)", () => {
    const sel = selectBestProvider({
      routeClass: "build",
      candidates: [candidate("scaleway"), candidate("pollinations"), candidate("bazaarlink")],
      health: { scaleway: authFailed(60_000) },
      now: NOW,
    });
    expect(sel.best).toBe("pollinations");
    expect(sel.attempts).toEqual(["pollinations", "bazaarlink"]);
    expect(sel.attempts).not.toContain("scaleway");
  });

  it("a provider that never called tools is excluded from build but allowed for ask", () => {
    const noTools: ProviderHealthInput = {
      ok: true,
      ms: 100,
      at: NOW - 60_000,
      toolCapable: false,
    };
    const buildSel = selectBestProvider({
      routeClass: "build",
      candidates: [candidate("talker"), candidate("builder")],
      health: { talker: noTools, builder: healthy(200) },
      now: NOW,
    });
    expect(buildSel.best).toBe("builder");
    expect(buildSel.attempts).not.toContain("talker");
    const askSel = selectBestProvider({
      routeClass: "ask",
      candidates: [candidate("talker"), candidate("builder")],
      health: { talker: noTools, builder: healthy(200) },
      now: NOW,
    });
    expect(askSel.attempts).toContain("talker");
  });

  it("a stale-failed talker stays excluded from build routes (toolCapable survives staleness)", () => {
    const staleTalker: ProviderHealthInput = {
      ok: false,
      ms: 0,
      at: NOW - FAILURE_STALE_MS - 1000,
      toolCapable: false,
    };
    const sel = selectBestProvider({
      routeClass: "build",
      candidates: [candidate("talker"), candidate("builder")],
      health: { talker: staleTalker, builder: healthy(200) },
      now: NOW,
    });
    expect(sel.attempts).not.toContain("talker");
    expect(sel.best).toBe("builder");
  });
});
