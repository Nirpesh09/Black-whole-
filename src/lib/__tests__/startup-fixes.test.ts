// Startup-death fixes (2026-12-05 Max re-test): a Max run died ~2 min in at
// "Thinking / 0 steps" with "The AI service couldn't serve that request.
// Please try again." — zero steps, zero files — before the research block,
// the read loop or the preview could even be exercised.
//
// Root causes, all reproduced here at the pure-module level:
//   1. The error is kind "model": a 400/404/422, or "unknown model" /
//      "model_not_found" / "does not exist" text (ai-errors). The run died
//      because every attempted candidate failed that way.
//   2. A "request" failure (unknown model — permanent: that model id will
//      never start existing on that backend) was forgotten after 10 min
//      (FAILURE_STALE_MS): only "auth" got the 24h exclusion. On a cold /
//      stale snapshot — every provider "unknown" — Max's preferCapability
//      put the frontier models first, including dahl/apmix, which the
//      repo itself documents as "unknown model" responders. The run
//      burned its attempts on dead providers and died.
//      The fix: a new failKind "dead" for permanent unknown-model
//      failures, excluded for 24h like auth — so the run's own
//      re-selection walks to working providers instead of more dead
//      frontier ones, and the next run never re-picks them.
//   3. The ?diag=1 diagnostic was dead on both ends: the client never
//      sent the header (nothing read ?diag=1), and failDetail only rode
//      on the data-summary — which a failed run never writes. The raw
//      failure text now rides on data-run-error (streamed + persisted)
//      when diagnostics are asked for, and the drain surfaces it
//      (sanitized) in the run record and timeline.
//   4. On a failed run, onFinish persisted ONLY the error parts, so the
//      research block and thinking the run DID produce vanished the
//      moment the run failed (the live message is cleared on finish) —
//      exactly why the re-test showed no research block at all. The
//      error branch now keeps the data-research + reasoning parts.
//
// Pure-logic coverage for the fixes; the server/client wiring is verified
// by parse checks and the live test that follows the push.
import { describe, expect, it } from "vitest";
import {
  describeAiError,
  isUnknownModelFailure,
  toFailKind,
} from "../ai-errors";
import {
  AUTH_FAILURE_STALE_MS,
  FAILURE_STALE_MS,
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

function deadFailed(ageMs: number): ProviderHealthInput {
  return { ok: false, ms: 0, at: NOW - ageMs, okStreak: 0, failStreak: 1, failKind: "dead" };
}

function requestFailed(ageMs: number): ProviderHealthInput {
  return { ok: false, ms: 0, at: NOW - ageMs, okStreak: 0, failStreak: 1, failKind: "request" };
}

function healthy(ms: number): ProviderHealthInput {
  return { ok: true, ms, at: NOW - 60_000, okStreak: 3, failStreak: 0 };
}

describe("isUnknownModelFailure — permanent unknown-model signal", () => {
  it("a 404 status is a dead model, even with generic text", () => {
    expect(isUnknownModelFailure({ statusCode: 404, message: "Not Found" })).toBe(true);
  });

  it("'unknown model' text is dead, even when the status was lost in the wrapper", () => {
    expect(isUnknownModelFailure(new Error("unknown model: glm-4.5-flash"))).toBe(true);
  });

  it("'model_not_found' text is dead", () => {
    expect(isUnknownModelFailure(new Error("model_not_found: the model does not exist"))).toBe(true);
  });

  it("'does not exist' text is dead", () => {
    expect(isUnknownModelFailure(new Error("The requested model does not exist"))).toBe(true);
  });

  it("a RetryError wrapping a 404 is dead (the wrapper is unwrapped)", () => {
    const wrapped = {
      message: "Failed after 3 attempts. Last error: Not Found",
      lastError: { statusCode: 404, message: "model not found" },
    };
    expect(isUnknownModelFailure(wrapped)).toBe(true);
  });

  it("a generic 400 'bad request' is NOT dead (request shape, not a dead model)", () => {
    expect(isUnknownModelFailure({ statusCode: 400, message: "Bad request" })).toBe(false);
  });

  it("'does not support tools' is NOT dead (a feature mismatch, not a dead model id)", () => {
    expect(
      isUnknownModelFailure(new Error("This model does not support tool calling")),
    ).toBe(false);
  });

  it("a 500 / 401 is NOT dead", () => {
    expect(isUnknownModelFailure({ statusCode: 500, message: "Internal Server Error" })).toBe(false);
    expect(isUnknownModelFailure({ statusCode: 401, message: "Unauthorized" })).toBe(false);
  });
});

describe("toFailKind — unknown-model maps to dead", () => {
  it("maps the exact re-test failure to dead", () => {
    const err = { statusCode: 404, message: "unknown model: mistral-large-latest" };
    const described = describeAiError(err);
    expect(described.kind).toBe("model");
    expect(described.message).toBe("The AI service couldn't serve that request. Please try again.");
    expect(toFailKind(described.kind, err)).toBe("dead");
  });

  it("maps a model failure with only 'does not support' text to request, not dead", () => {
    const err = new Error("This model does not support structured outputs");
    expect(describeAiError(err).kind).toBe("model");
    expect(toFailKind("model", err)).toBe("request");
  });

  it("keeps the previous mapping for every other kind", () => {
    expect(toFailKind("auth", new Error("x"))).toBe("auth");
    expect(toFailKind("credits", new Error("x"))).toBe("capacity");
    expect(toFailKind("rate_limit", new Error("x"))).toBe("capacity");
    expect(toFailKind("exhausted", new Error("x"))).toBe("capacity");
    expect(toFailKind("unknown", new Error("x"))).toBe("other");
    expect(toFailKind("model", new Error("bad request"))).toBe("request");
  });
});

describe("selectBestProvider — a dead provider is excluded for 24h", () => {
  it("a freshly dead provider is not selectable, even with preferCapability (Max)", () => {
    const candidates = [candidate("mistral"), candidate("cerebras")];
    const health: Record<string, ProviderHealthInput> = {
      mistral: deadFailed(60_000),
    };
    const sel = selectBestProvider({
      routeClass: "build",
      candidates,
      health,
      now: NOW,
      preferCapability: true,
    });
    expect(sel.attempts).toEqual(["cerebras"]);
    expect(sel.best).toBe("cerebras");
    expect(sel.noHealthyProvider).toBe(false);
  });

  it("a dead record older than 24h is selectable again (stale — the model may be back)", () => {
    const candidates = [candidate("mistral"), candidate("cerebras")];
    const health: Record<string, ProviderHealthInput> = {
      mistral: deadFailed(AUTH_FAILURE_STALE_MS + 60_000),
    };
    const sel = selectBestProvider({
      routeClass: "build",
      candidates,
      health,
      now: NOW,
      preferCapability: true,
    });
    // Both unknown-tier now; capability breaks the tie, mistral (3) wins.
    expect(sel.attempts[0]).toBe("mistral");
  });

  it("a plain request failure older than 10 min is still selectable (unchanged behaviour)", () => {
    const candidates = [candidate("mistral"), candidate("cerebras")];
    const health: Record<string, ProviderHealthInput> = {
      mistral: requestFailed(FAILURE_STALE_MS + 60_000),
    };
    const sel = selectBestProvider({
      routeClass: "build",
      candidates,
      health,
      now: NOW,
      preferCapability: true,
    });
    expect(sel.attempts[0]).toBe("mistral");
  });

  it("a dead provider is excluded even when it is the ONLY frontier pick", () => {
    const candidates = [candidate("mistral"), candidate("cerebras"), candidate("groq")];
    const health: Record<string, ProviderHealthInput> = {
      mistral: deadFailed(5 * 60_000),
      cerebras: healthy(800),
      groq: healthy(1200),
    };
    const sel = selectBestProvider({
      routeClass: "build",
      candidates,
      health,
      now: NOW,
      preferCapability: true,
    });
    expect(sel.attempts).not.toContain("mistral");
    expect(sel.attempts).toEqual(["cerebras", "groq"]);
  });

  it("reproduces the re-test walk: cold snapshot picks frontier first, then skips the dead ones", () => {
    const candidates = [
      candidate("cloudflare"),
      candidate("cerebras"),
      candidate("sambanova"),
      candidate("mistral"),
      candidate("groq"),
      candidate("openrouter"),
      candidate("glm"),
    ];
    // Cold snapshot: nothing observed — every provider "unknown" tier.
    // Max (preferCapability) picks the frontier models first.
    const cold = selectBestProvider({
      routeClass: "build",
      candidates,
      health: {},
      now: NOW,
      preferCapability: true,
    });
    expect(cold.attempts).toEqual(["mistral", "openrouter", "glm"]);

    // The run's own attempts just failed with "unknown model": those
    // three are now recorded dead. The re-selection must walk to working
    // providers instead of burning its budget on more dead frontier ones.
    const afterFailures: Record<string, ProviderHealthInput> = {
      mistral: deadFailed(5_000),
      openrouter: deadFailed(5_000),
      glm: deadFailed(5_000),
    };
    const reselected = selectBestProvider({
      routeClass: "build",
      candidates,
      health: afterFailures,
      now: NOW,
      preferCapability: true,
    });
    expect(reselected.attempts).not.toContain("mistral");
    expect(reselected.attempts).not.toContain("openrouter");
    expect(reselected.attempts).not.toContain("glm");
    expect(reselected.attempts.length).toBe(3);
    expect(reselected.noHealthyProvider).toBe(false);
  });

  it("returns noHealthyProvider only when every candidate is dead or unconfigured", () => {
    const candidates = [candidate("mistral"), candidate("openrouter")];
    const health: Record<string, ProviderHealthInput> = {
      mistral: deadFailed(60_000),
      openrouter: deadFailed(60_000),
    };
    const sel = selectBestProvider({
      routeClass: "build",
      candidates,
      health,
      now: NOW,
      preferCapability: true,
    });
    expect(sel.noHealthyProvider).toBe(true);
    expect(sel.attempts).toEqual([]);
  });
});
