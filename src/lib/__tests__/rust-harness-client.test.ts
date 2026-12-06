// Tests for the Rust harness sidecar client (src/lib/rust-harness-client.ts).
//
// Contract under test:
//   - Flag off (BH_RUST_HARNESS_URL unset/empty) -> the TypeScript path is
//     used and fetch is never called.
//   - Sidecar unreachable / timeout / non-200 / malformed -> invisible
//     fallback to TypeScript, same return shape, no throw.
//   - Sidecar returns a decision that agrees with TypeScript -> the Rust
//     answer is used (observable: fetch was called, result equals the TS
//     decision).
//   - Sidecar disagrees with TypeScript -> parity alarm logged, TS used.
//   - serializeRawError walks the SDK wrapper nesting (lastError /
//     errors[] / cause / error) and caps depth so cyclic errors terminate.
//
// These tests use a mocked fetch. The test that needs a LIVE sidecar is
// sidecar-parity.test.ts (skips when the sidecar is not running) — not this
// file.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeAiError, rawFailureText, toFailKind } from "../ai-errors";
import {
  MAX_BEST_PROVIDER_ATTEMPTS,
  selectBestProvider,
  type ProviderCandidateInput,
  type ProviderHealthInput,
} from "../best-provider.server";
import {
  classifyFailureViaSidecar,
  selectBestProviderViaSidecar,
  serializeRawError,
} from "../rust-harness-client";

const NOW = 1_796_200_000_000;
const SIDECAR = "http://127.0.0.1:8080";

function candidate(
  id: string,
  overrides: Partial<ProviderCandidateInput> = {},
): ProviderCandidateInput {
  return { id, configured: true, supportsStructuredOutputs: true, coolingDown: false, ...overrides };
}

function healthy(ms: number): ProviderHealthInput {
  return { ok: true, ms, at: NOW - 60_000, okStreak: 3, failStreak: 0 };
}

function deadRecently(ageMs: number): ProviderHealthInput {
  return { ok: false, ms: 0, at: NOW - ageMs, okStreak: 0, failStreak: 1, failKind: "dead" };
}

const SELECTION_INPUT = {
  routeClass: "build" as const,
  candidates: [candidate("scaleway"), candidate("groq")],
  health: { scaleway: deadRecently(60_000), groq: healthy(300) },
  now: NOW,
  maxAttempts: 3,
  preferCapability: false,
};

type FetchMock = ReturnType<typeof vi.fn>;

function mockFetchJson(body: unknown, ok = true): FetchMock {
  return vi.fn(async () => ({ ok, json: async () => body }));
}

function mockFetchReject(error: unknown): FetchMock {
  return vi.fn(async () => {
    throw error;
  });
}

beforeEach(() => {
  vi.stubEnv("BH_RUST_HARNESS_URL", SIDECAR);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("flag off -> TypeScript path, fetch never called", () => {
  it("selection with the URL unset uses TS and never fetches", async () => {
    vi.stubEnv("BH_RUST_HARNESS_URL", "");
    const fetchSpy = vi.fn(async () => ({ ok: true, json: async () => ({}) }));
    vi.stubGlobal("fetch", fetchSpy);
    const got = await selectBestProviderViaSidecar(SELECTION_INPUT);
    expect(got).toEqual(
      selectBestProvider({ ...SELECTION_INPUT, maxAttempts: MAX_BEST_PROVIDER_ATTEMPTS }),
    );
    expect(got.best).toBe("groq");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("classification with the URL unset uses TS, viaSidecar false", async () => {
    vi.stubEnv("BH_RUST_HARNESS_URL", "");
    vi.stubGlobal("fetch", vi.fn());
    const err = { statusCode: 423, responseBody: '{"error":{"code":423,"message":"This model has been disabled from quotas or consumption limits."}}' };
    const got = await classifyFailureViaSidecar(err);
    expect(got.viaSidecar).toBe(false);
    expect(got.failure.kind).toBe("model");
    expect(got.failKind).toBe("dead");
  });
});

describe("selection: sidecar failure -> invisible TS fallback", () => {
  const expected = () =>
    selectBestProvider({ ...SELECTION_INPUT, maxAttempts: 3 });

  it("unreachable sidecar (fetch rejects) falls back to TS", async () => {
    vi.stubGlobal("fetch", mockFetchReject(new TypeError("fetch failed")));
    const got = await selectBestProviderViaSidecar(SELECTION_INPUT);
    expect(got).toEqual(expected());
    expect(got.best).toBe("groq");
  });

  it("timeout (fetch rejects with AbortError) falls back to TS", async () => {
    const abort = new Error("The operation was aborted");
    abort.name = "AbortError";
    vi.stubGlobal("fetch", mockFetchReject(abort));
    const got = await selectBestProviderViaSidecar(SELECTION_INPUT);
    expect(got).toEqual(expected());
  });

  it("non-200 sidecar response falls back to TS", async () => {
    vi.stubGlobal("fetch", mockFetchJson({ ok: false, error: "boom" }, false));
    const got = await selectBestProviderViaSidecar(SELECTION_INPUT);
    expect(got).toEqual(expected());
  });

  it("malformed sidecar response (wrong field types) falls back to TS", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetchJson({ best: 123, attempts: "groq", ranked: [], excluded: [], noHealthyProvider: false, reason: "x" }),
    );
    const got = await selectBestProviderViaSidecar(SELECTION_INPUT);
    expect(got).toEqual(expected());
  });

  it("non-object sidecar response falls back to TS", async () => {
    vi.stubGlobal("fetch", mockFetchJson([1, 2, 3]));
    const got = await selectBestProviderViaSidecar(SELECTION_INPUT);
    expect(got).toEqual(expected());
  });
});

describe("selection: agreeing sidecar -> Rust answer used", () => {
  it("uses the sidecar result when it matches TS (fetch called, same decision)", async () => {
    const ts = selectBestProvider({ ...SELECTION_INPUT, maxAttempts: 3 });
    const fetchMock = mockFetchJson(JSON.parse(JSON.stringify(ts)));
    vi.stubGlobal("fetch", fetchMock);
    const got = await selectBestProviderViaSidecar(SELECTION_INPUT);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toBe(`${SIDECAR}/select-provider`);
    expect(init.method).toBe("POST");
    const sent = JSON.parse(String(init.body));
    expect(sent.now).toBe(NOW); // same timestamp to both sides
    expect(sent.maxAttempts).toBe(3);
    expect(got).toEqual(ts);
    expect(got.best).toBe("groq");
    // A successful sidecar decision is INFO, not an error: the 2026-12-06
    // live test showed all 8 [rust-harness] lines at ERROR level in
    // Lovable's log viewer even though the sidecar answered and agreed.
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining("via sidecar"));
    expect(console.error).not.toHaveBeenCalledWith(
      expect.stringContaining("via sidecar"),
      expect.anything(),
    );
  });
});

describe("selection: parity mismatch -> TS used, alarm logged", () => {
  it("a sidecar that picks a different provider loses to TS", async () => {
    const ts = selectBestProvider({ ...SELECTION_INPUT, maxAttempts: 3 });
    const wrong = { ...ts, best: "scaleway", attempts: ["scaleway"], reason: "best provider is scaleway (failed)" };
    vi.stubGlobal("fetch", mockFetchJson(JSON.parse(JSON.stringify(wrong))));
    const got = await selectBestProviderViaSidecar(SELECTION_INPUT);
    expect(got).toEqual(ts);
    expect(got.best).toBe("groq");
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("parity mismatch"),
      expect.anything(),
    );
  });
});

describe("classification: sidecar paths", () => {
  const err = {
    statusCode: 423,
    responseBody:
      '{"error":{"code":423,"message":"This model has been disabled from quotas or consumption limits."}}',
  };

  it("agreeing sidecar -> viaSidecar true, Rust decision used", async () => {
    const failure = describeAiError(err);
    const agree = {
      status: failure.status ?? null,
      kind: failure.kind,
      message: failure.message,
      failKind: toFailKind(failure.kind, err),
      isDisabledModel: true,
      isUnknownModel: false,
      isContextLength: false,
      window: null,
      promptTokens: null,
      raw: rawFailureText(err),
    };
    vi.stubGlobal("fetch", mockFetchJson(agree));
    const got = await classifyFailureViaSidecar(err);
    expect(got.viaSidecar).toBe(true);
    expect(got.failKind).toBe("dead");
    expect(got.failure.kind).toBe("model");
    // Success is INFO (see the selection test above); the ERROR level is
    // reserved for a parity mismatch, which must never be silent.
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining("via sidecar"));
    expect(console.error).not.toHaveBeenCalledWith(
      expect.stringContaining("via sidecar"),
      expect.anything(),
    );
  });

  it("sidecar unreachable -> TS decision, viaSidecar false", async () => {
    vi.stubGlobal("fetch", mockFetchReject(new TypeError("fetch failed")));
    const got = await classifyFailureViaSidecar(err);
    expect(got.viaSidecar).toBe(false);
    expect(got.failKind).toBe("dead");
  });

  it("sidecar disagrees (kind auth vs model) -> TS used, alarm logged", async () => {
    const failure = describeAiError(err);
    const disagree = {
      status: 401,
      kind: "auth",
      message: "not authorized",
      failKind: "auth",
      isDisabledModel: false,
      isUnknownModel: false,
      isContextLength: false,
      window: null,
      promptTokens: null,
      raw: "x",
    };
    expect(failure.kind).toBe("model"); // guard: the TS side really says model
    vi.stubGlobal("fetch", mockFetchJson(disagree));
    const got = await classifyFailureViaSidecar(err);
    expect(got.viaSidecar).toBe(false);
    expect(got.failKind).toBe("dead");
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("parity mismatch"),
      expect.anything(),
    );
  });

  it("malformed sidecar response -> TS used", async () => {
    vi.stubGlobal("fetch", mockFetchJson({ kind: "model" }));
    const got = await classifyFailureViaSidecar(err);
    expect(got.viaSidecar).toBe(false);
    expect(got.failKind).toBe("dead");
  });
});

describe("serializeRawError", () => {
  it("walks a nested RetryError (lastError -> responseBody)", () => {
    const err = {
      message: "Failed after 3 attempts. Last error: 423",
      lastError: {
        statusCode: 423,
        responseBody: '{"error":{"message":"disabled"}}',
      },
    };
    const got = serializeRawError(err);
    expect(got.lastError?.statusCode).toBe(423);
    expect(got.lastError?.responseBody).toContain("disabled");
  });

  it("turns a plain string into { message }", () => {
    expect(serializeRawError("boom")).toEqual({ message: "boom" });
  });

  it("maps errors[] and cause", () => {
    const err = { cause: { message: "inner" }, errors: [{ message: "e1" }] };
    const got = serializeRawError(err);
    expect(got.cause?.message).toBe("inner");
    expect(got.errors?.[0]?.message).toBe("e1");
  });

  it("caps depth on a cyclic error instead of looping", () => {
    const cyclic: Record<string, unknown> = { message: "loop" };
    cyclic.cause = cyclic;
    const got = serializeRawError(cyclic);
    // Depth 0..5 walked, then {} at the cap — terminates, no throw.
    let depth = 0;
    let node: Record<string, unknown> | undefined = got as unknown as Record<string, unknown>;
    while (node?.cause && typeof node.cause === "object") {
      depth += 1;
      node = node.cause as Record<string, unknown>;
    }
    expect(depth).toBeLessThanOrEqual(6);
    expect(got.message).toBe("loop");
  });

  it("drops non-finite status codes and empty strings", () => {
    expect(serializeRawError({ statusCode: Number.NaN, message: "" })).toEqual({});
  });
});
