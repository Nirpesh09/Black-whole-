// Parity battery: the same inputs through (a) the TypeScript functions
// and (b) the running Rust sidecar, diffing the outputs. Zero mismatches
// is the bar — the sidecar must return the same decision the TS function
// returns for the same input (the parity contract).
//
// This test NEEDS a live sidecar: start it first
//   cargo run -p bh-sidecar --release
// (or ./target/release/bh-sidecar). Override its address with
// BH_SIDECAR_URL. When the sidecar is unreachable, every case SKIPS
// (it does not fail) — the mocked-fetch client tests in
// rust-harness-client.test.ts are the ones that run without a sidecar.
//
// Cases: the demo scenarios (Scaleway 423 -> dead + 24h exclusion +
// re-selection; context-overflow parse; 2 silent rounds -> stop;
// plan-proposed -> wait; verify-error resolution is covered by the
// completion battery), plus a failure-classification battery
// (auth / unknown-model / capacity / credits / request / other) and a
// provider-selection battery (healthy best, dead-excluded,
// capacity-cooldown, all-dead fallback).

import { beforeAll, describe, expect, it } from "vitest";
import {
  describeAiError,
  isContextLengthError,
  isDisabledModelFailure,
  isUnknownModelFailure,
  rawFailureText,
  toFailKind,
} from "../ai-errors";
import {
  selectBestProvider,
  type ProviderCandidateInput,
  type ProviderHealthInput,
} from "../best-provider.server";
import { nextNoProgressRounds, shouldStopForNoProgress } from "../run-health";
import {
  isCompleteBuildRun,
  isEvidenceCompleteRun,
  isLoopFinishedRun,
} from "../agent-build-completion";
import { modeStatement, normalizeReasoningLevel } from "../reasoning-effort";

const SIDECAR_URL = (process.env.BH_SIDECAR_URL ?? "http://127.0.0.1:8080").replace(/\/+$/, "");
const NOW = 1_796_200_000_000;

let sidecarUp = false;

async function post(path: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(`${SIDECAR_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`sidecar ${path} -> HTTP ${res.status}`);
  const parsed: unknown = await res.json();
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`sidecar ${path} -> non-object response`);
  }
  return parsed as Record<string, unknown>;
}

beforeAll(async () => {
  try {
    const res = await fetch(`${SIDECAR_URL}/health`, {
      signal: AbortSignal.timeout(2000),
    });
    sidecarUp = res.ok;
  } catch {
    sidecarUp = false;
  }
  if (!sidecarUp) {
    console.log(
      `[parity] sidecar not reachable at ${SIDECAR_URL} — cases will SKIP. Start it with: cargo run -p bh-sidecar --release`,
    );
  }
});

type Ctx = { skip: () => void };
function guard(ctx: Ctx): void {
  if (!sidecarUp) ctx.skip();
}

// ---------------------------------------------------------------------------
// Failure classification
// ---------------------------------------------------------------------------

const CLASSIFY_CASES: Array<{ name: string; err: unknown }> = [
  {
    name: "Scaleway 423 disabled-model",
    err: {
      statusCode: 423,
      responseBody:
        '{"error":{"code":423,"message":"This model has been disabled from quotas or consumption limits. More information: https://www.scaleway.com/en/docs/generative-ai"}}',
    },
  },
  {
    name: "context overflow (24k window, 24001 tokens)",
    err: new Error(
      "This model's maximum context length is 24000 tokens. However, your prompt contains at least 24001 input tokens, which exceeds this limit.",
    ),
  },
  {
    name: "auth 401",
    err: { statusCode: 401, message: "Unauthorized" },
  },
  {
    name: "unknown model 404",
    err: { statusCode: 404, message: "model_not_found: no such model" },
  },
  {
    name: "rate limit 429",
    err: { statusCode: 429, message: "rate limit exceeded, retry later" },
  },
  {
    name: "credits 402",
    err: { statusCode: 402, message: "Payment Required" },
  },
  {
    name: "credits text, status lost",
    err: new Error("Insufficient credits. Add more credits to continue."),
  },
  {
    name: "overloaded 503",
    err: { statusCode: 503, message: "The service is overloaded" },
  },
  {
    name: "generic unknown error",
    err: new Error("something broke downstream"),
  },
  {
    name: "nested RetryError wrapping a 423",
    err: {
      message: "Failed after 3 attempts. Last error: 423",
      lastError: {
        statusCode: 423,
        responseBody:
          '{"error":{"code":423,"message":"This model has been disabled from quotas or consumption limits."}}',
      },
    },
  },
  {
    name: "does-not-support-tools 400",
    err: { statusCode: 400, message: "This model does not support tools" },
  },
  {
    name: "plain string error",
    err: "Agent chat failed, try again later.",
  },
];

describe("parity: failure classification", () => {
  for (const { name, err } of CLASSIFY_CASES) {
    it(name, async (ctx) => {
      guard(ctx);
      const failure = describeAiError(err);
      // isContextLengthError takes the RAW TEXT, not the error object
      // (build-chat.ts:6035 passes lastFailRaw) — same input the sidecar
      // feeds its own context-length check.
      const raw = rawFailureText(err);
      const ctxLen = isContextLengthError(raw);
      const ts = {
        status: failure.status ?? null,
        kind: failure.kind,
        message: failure.message,
        failKind: toFailKind(failure.kind, err),
        isDisabledModel: isDisabledModelFailure(err),
        isUnknownModel: isUnknownModelFailure(err),
        isContextLength: ctxLen !== null,
        window: ctxLen?.window ?? null,
        promptTokens: ctxLen?.promptTokens ?? null,
        raw,
      };
      const rust = await post("/classify-failure", {
        error: serializeForSidecar(err),
      });
      expect(rust).toEqual(ts);
    });
  }

  it("demo scenario: 423 -> dead -> re-selection excludes the dead provider", async (ctx) => {
    guard(ctx);
    const err = CLASSIFY_CASES[0].err;
    const rustClassified = await post("/classify-failure", {
      error: serializeForSidecar(err),
    });
    expect(rustClassified.failKind).toBe("dead");
    const candidates = [
      {
        id: "scaleway",
        configured: true,
        supportsStructuredOutputs: true,
        coolingDown: false,
      },
      {
        id: "groq",
        configured: true,
        supportsStructuredOutputs: true,
        coolingDown: false,
      },
    ];
    const health = {
      scaleway: {
        ok: false,
        ms: 0,
        at: NOW - 60_000,
        failKind: "dead" as const,
      },
      groq: { ok: true, ms: 300, at: NOW - 60_000 },
    };
    const body: Parameters<typeof selectBestProvider>[0] = {
      routeClass: "build",
      candidates,
      health,
      now: NOW,
      maxAttempts: 3,
      preferCapability: false,
    };
    const ts = selectBestProvider(body);
    const rust = await post("/select-provider", body);
    expect(rust).toEqual(JSON.parse(JSON.stringify(ts)));
    expect(ts.best).toBe("groq");
    expect(ts.excluded.some((e) => e.id === "scaleway")).toBe(true);
  });
});

// The client serializer, inlined here so the parity battery does not depend
// on the client module under test (it tests the sidecar, not the client).
function serializeForSidecar(err: unknown, depth = 0): Record<string, unknown> {
  if (depth > 5) return {};
  if (typeof err === "string") return err ? { message: err } : {};
  if (!err || typeof err !== "object") return {};
  const rec = err as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  if (typeof rec.message === "string" && rec.message) out.message = rec.message;
  if (typeof rec.statusCode === "number" && Number.isFinite(rec.statusCode))
    out.statusCode = rec.statusCode;
  if (typeof rec.status === "number" && Number.isFinite(rec.status)) out.status = rec.status;
  if (typeof rec.responseBody === "string" && rec.responseBody) out.responseBody = rec.responseBody;
  for (const key of ["lastError", "cause", "error"]) {
    const inner = rec[key];
    if (inner && typeof inner === "object") out[key] = serializeForSidecar(inner, depth + 1);
  }
  if (Array.isArray(rec.errors)) {
    out.errors = rec.errors
      .filter((e): e is Record<string, unknown> => !!e && typeof e === "object")
      .map((e) => serializeForSidecar(e, depth + 1));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Provider selection
// ---------------------------------------------------------------------------

function candidate(
  id: string,
  overrides: Partial<ProviderCandidateInput> = {},
): ProviderCandidateInput {
  return {
    id,
    configured: true,
    supportsStructuredOutputs: true,
    coolingDown: false,
    ...overrides,
  };
}
function healthy(ms: number): ProviderHealthInput {
  return { ok: true, ms, at: NOW - 60_000, okStreak: 3, failStreak: 0 };
}
function failed(failKind: ProviderHealthInput["failKind"], ageMs: number): ProviderHealthInput {
  return {
    ok: false,
    ms: 0,
    at: NOW - ageMs,
    okStreak: 0,
    failStreak: 1,
    failKind,
  };
}

const SELECTION_CASES: Array<{
  name: string;
  body: {
    routeClass: "ask" | "edit" | "build" | "deep" | "game";
    candidates: ProviderCandidateInput[];
    health: Record<string, ProviderHealthInput>;
    now: number;
    maxAttempts: number;
    preferCapability: boolean;
  };
}> = [
  {
    name: "healthy best (fastest healthy wins)",
    body: {
      routeClass: "build",
      candidates: [candidate("scaleway"), candidate("groq"), candidate("groq2")],
      health: {
        scaleway: healthy(500),
        groq: healthy(300),
        groq2: healthy(900),
      },
      now: NOW,
      maxAttempts: 3,
      preferCapability: false,
    },
  },
  {
    name: "dead-excluded (24h)",
    body: {
      routeClass: "build",
      candidates: [candidate("scaleway"), candidate("groq")],
      health: { scaleway: failed("dead", 60_000), groq: healthy(300) },
      now: NOW,
      maxAttempts: 3,
      preferCapability: false,
    },
  },
  {
    name: "capacity-cooldown (10 min)",
    body: {
      routeClass: "build",
      candidates: [candidate("scaleway"), candidate("groq")],
      health: { scaleway: failed("capacity", 60_000), groq: healthy(300) },
      now: NOW,
      maxAttempts: 3,
      preferCapability: false,
    },
  },
  {
    name: "stale dead failure (>24h) is selectable again",
    body: {
      routeClass: "build",
      candidates: [candidate("scaleway"), candidate("groq")],
      health: {
        scaleway: failed("dead", 25 * 60 * 60 * 1000),
        groq: healthy(300),
      },
      now: NOW,
      maxAttempts: 3,
      preferCapability: false,
    },
  },
  {
    name: "all-dead fallback",
    body: {
      routeClass: "build",
      candidates: [candidate("scaleway"), candidate("groq")],
      health: {
        scaleway: failed("dead", 60_000),
        groq: failed("dead", 60_000),
      },
      now: NOW,
      maxAttempts: 3,
      preferCapability: false,
    },
  },
  {
    name: "unconfigured candidate is not-configured",
    body: {
      routeClass: "build",
      candidates: [candidate("scaleway", { configured: false }), candidate("groq")],
      health: { groq: healthy(300) },
      now: NOW,
      maxAttempts: 3,
      preferCapability: false,
    },
  },
  {
    name: "cooling-down candidate is cooling-down",
    body: {
      routeClass: "build",
      candidates: [candidate("scaleway", { coolingDown: true }), candidate("groq")],
      health: { scaleway: healthy(100), groq: healthy(300) },
      now: NOW,
      maxAttempts: 3,
      preferCapability: false,
    },
  },
  {
    name: "preferCapability on Max ranks frontier first",
    body: {
      routeClass: "deep",
      candidates: [candidate("groq"), candidate("agentrouter")],
      health: { groq: healthy(100), agentrouter: healthy(500) },
      now: NOW,
      maxAttempts: 3,
      preferCapability: true,
    },
  },
  {
    name: "no candidates at all",
    body: {
      routeClass: "ask",
      candidates: [],
      health: {},
      now: NOW,
      maxAttempts: 3,
      preferCapability: false,
    },
  },
];

describe("parity: provider selection", () => {
  for (const { name, body } of SELECTION_CASES) {
    it(name, async (ctx) => {
      guard(ctx);
      const ts = selectBestProvider(body);
      const rust = await post("/select-provider", body);
      expect(rust).toEqual(JSON.parse(JSON.stringify(ts)));
    });
  }
});

// ---------------------------------------------------------------------------
// No-progress
// ---------------------------------------------------------------------------

const NO_PROGRESS_CASES: Array<{
  name: string;
  input: {
    actions: number;
    files: number;
    commands: number;
    transientFailure: boolean;
    current: number;
    hadToolCalls?: boolean;
    planProposed?: boolean;
  };
}> = [
  {
    name: "silent round increments (0 -> 1)",
    input: {
      actions: 0,
      files: 0,
      commands: 0,
      transientFailure: false,
      current: 0,
    },
  },
  {
    name: "second silent round reaches the stop (1 -> 2)",
    input: {
      actions: 0,
      files: 0,
      commands: 0,
      transientFailure: false,
      current: 1,
    },
  },
  {
    name: "plan proposed waits (resets to 0)",
    input: {
      actions: 0,
      files: 0,
      commands: 0,
      transientFailure: false,
      current: 1,
      planProposed: true,
    },
  },
  {
    name: "transient failure with no tool calls pauses",
    input: {
      actions: 0,
      files: 0,
      commands: 0,
      transientFailure: true,
      current: 1,
      hadToolCalls: false,
    },
  },
  {
    name: "transient failure after tool calls increments",
    input: {
      actions: 0,
      files: 0,
      commands: 0,
      transientFailure: true,
      current: 1,
      hadToolCalls: true,
    },
  },
  {
    name: "work done resets to 0",
    input: {
      actions: 2,
      files: 1,
      commands: 0,
      transientFailure: false,
      current: 1,
    },
  },
  {
    name: "command run resets to 0",
    input: {
      actions: 0,
      files: 0,
      commands: 1,
      transientFailure: true,
      current: 1,
      hadToolCalls: true,
    },
  },
];

describe("parity: no-progress", () => {
  for (const { name, input } of NO_PROGRESS_CASES) {
    it(name, async (ctx) => {
      guard(ctx);
      const next = nextNoProgressRounds(input);
      const ts = { nextCount: next, shouldStop: shouldStopForNoProgress(next) };
      const rust = await post("/no-progress", input);
      expect(rust).toEqual(ts);
    });
  }
});

// ---------------------------------------------------------------------------
// Completion
// ---------------------------------------------------------------------------

const COMPLETION_CASES: Array<{
  name: string;
  input: {
    tasks: Array<{ status: string }>;
    checksOk: boolean | null;
    projectFiles: string[];
    filesChanged: string[];
    filesTouched: number;
    continuationRounds: number;
  };
}> = [
  {
    name: "all tasks done + checks + files -> complete",
    input: {
      tasks: [{ status: "done" }, { status: "done" }],
      checksOk: true,
      projectFiles: ["index.html"],
      filesChanged: ["index.html"],
      filesTouched: 1,
      continuationRounds: 0,
    },
  },
  {
    name: "evidence complete with no task list (model never planned)",
    input: {
      tasks: [],
      checksOk: true,
      projectFiles: ["index.html", "styles.css"],
      filesChanged: ["index.html"],
      filesTouched: 2,
      continuationRounds: 0,
    },
  },
  {
    name: "a failed task blocks the evidence finish",
    input: {
      tasks: [{ status: "failed" }],
      checksOk: true,
      projectFiles: ["index.html"],
      filesChanged: ["index.html"],
      filesTouched: 1,
      continuationRounds: 0,
    },
  },
  {
    name: "loop finished: files on disk after one nudge round",
    input: {
      tasks: [{ status: "pending" }],
      checksOk: null,
      projectFiles: ["index.html"],
      filesChanged: ["index.html"],
      filesTouched: 1,
      continuationRounds: 1,
    },
  },
  {
    name: "nothing written -> nothing complete",
    input: {
      tasks: [{ status: "pending" }],
      checksOk: null,
      projectFiles: [],
      filesChanged: [],
      filesTouched: 0,
      continuationRounds: 0,
    },
  },
  {
    name: "checks never ran -> not complete",
    input: {
      tasks: [{ status: "done" }],
      checksOk: null,
      projectFiles: ["index.html"],
      filesChanged: ["index.html"],
      filesTouched: 1,
      continuationRounds: 0,
    },
  },
];

describe("parity: completion", () => {
  for (const { name, input } of COMPLETION_CASES) {
    it(name, async (ctx) => {
      guard(ctx);
      const ts = {
        isComplete: isCompleteBuildRun({
          tasks: input.tasks,
          checksOk: input.checksOk,
          projectFiles: input.projectFiles,
        }),
        isEvidenceComplete: isEvidenceCompleteRun({
          checksOk: input.checksOk,
          projectFiles: input.projectFiles,
          filesChanged: input.filesChanged,
          tasks: input.tasks,
        }),
        isLoopFinished: isLoopFinishedRun({
          tasks: input.tasks,
          filesTouched: input.filesTouched,
          continuationRounds: input.continuationRounds,
        }),
      };
      const rust = await post("/completion", input);
      expect(rust).toEqual(ts);
    });
  }
});

// ---------------------------------------------------------------------------
// Mode statement
// ---------------------------------------------------------------------------

describe("parity: mode statement", () => {
  for (const level of ["low", "medium", "high", "max", undefined, "turbo", "", "MAX"] as const) {
    it(`level ${JSON.stringify(level)} -> ${level === undefined || (typeof level === "string" && !["low", "medium", "high", "max"].includes(level)) ? "Low" : level}`, async (ctx) => {
      guard(ctx);
      const ts = { statement: modeStatement(normalizeReasoningLevel(level)) };
      const rust = await post("/mode-statement", level === undefined ? {} : { level });
      expect(rust).toEqual(ts);
    });
  }
});
