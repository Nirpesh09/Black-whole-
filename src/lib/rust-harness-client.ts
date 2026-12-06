/**
 * Rust harness sidecar client — the TypeScript agent's way of asking the
 * Rust harness (bh-sidecar) for a decision instead of deciding in-process.
 *
 * The sidecar is OFF by default: when `BH_RUST_HARNESS_URL` is unset or
 * empty, every function below just runs the TypeScript implementation and
 * the agent behaves exactly as it did before this file existed. Publishing
 * this changes live behaviour by exactly zero until the URL is set in
 * Lovable secrets.
 *
 * Rollout contract (this is what makes the sidecar safe to test live):
 * - The TypeScript result is ALWAYS computed first — it is both the
 *   fallback and the parity oracle. The sidecar is consulted in parallel
 *   (selection) or as the primary (classification) and its answer is used
 *   ONLY when it agrees with the TypeScript decision on every decision
 *   field. A disagreement is a bug alarm, not a silent divergence: it is
 *   logged and the TypeScript result is used.
 * - On ANY sidecar failure (unreachable, timeout, non-200, malformed
 *   response) the TypeScript result is used, invisibly to the caller: the
 *   same return shape, no throw. Stopping the sidecar mid-run is a
 *   rollback — the agent keeps working on TypeScript alone.
 * - Timeout is 1000ms (see postToSidecar): the sidecar is local and
 *   answers in <1ms when up (smoke-tested); a slow sidecar must never
 *   stall the agent — 1000ms bounds the damage to one second on the
 *   failure path, and the TypeScript answer is already in hand.
 *
 * Server-only: this reads process.env and is imported only from
 * build-chat.ts (a server route). Never import it from client components.
 */

import {
  MAX_BEST_PROVIDER_ATTEMPTS,
  selectBestProvider,
  type BestProviderSelection,
  type ProviderCandidateInput,
  type ProviderHealthInput,
} from "./best-provider.server";
import {
  describeAiError,
  rawFailureText,
  toFailKind,
  type AiFailure,
} from "./ai-errors";
import type { RouteClass } from "./ai-router.server";

export type FailKind = ReturnType<typeof toFailKind>;

/** The sidecar base URL (no trailing slash), or null when the flag is off. */
export function rustHarnessUrl(): string | null {
  const raw = process.env.BH_RUST_HARNESS_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "");
}

export function isRustHarnessEnabled(): boolean {
  return rustHarnessUrl() !== null;
}

/**
 * POST JSON to the sidecar with a hard timeout. Returns the parsed JSON
 * body, or null on ANY failure: unreachable, timeout, non-200, non-JSON
 * body, or a JSON body that is not an object. Never throws — callers
 * treat null as "use TypeScript".
 */
async function postToSidecar(
  path: string,
  body: unknown,
): Promise<Record<string, unknown> | null> {
  const base = rustHarnessUrl();
  if (!base) return null;
  try {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      // The sidecar is local and answers in <1ms when up; a slow sidecar
      // must never stall the agent. 1000ms bounds the damage to one
      // second on the failure path — the TypeScript answer is already
      // computed by the time this returns null.
      signal: AbortSignal.timeout(1000),
    });
    if (!res.ok) return null;
    const parsed: unknown = await res.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Error serialization: the SDK error shape, as JSON, for the sidecar.
// Mirrors unwrapProviderError's 5-level walk (lastError / errors[] /
// cause / error); a plain string becomes { message }. Depth-capped, so a
// cyclic error object cannot loop forever. Never throws.
// ---------------------------------------------------------------------------

export type RawErrorJson = {
  message?: string;
  statusCode?: number;
  status?: number;
  responseBody?: string;
  lastError?: RawErrorJson;
  errors?: RawErrorJson[];
  cause?: RawErrorJson;
  error?: RawErrorJson;
};

function pickString(rec: Record<string, unknown>, key: string): string | undefined {
  const v = rec[key];
  return typeof v === "string" && v ? v : undefined;
}

function pickNumber(rec: Record<string, unknown>, key: string): number | undefined {
  const v = rec[key];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

export function serializeRawError(err: unknown, depth = 0): RawErrorJson {
  if (depth > 5) return {};
  if (typeof err === "string") return err ? { message: err } : {};
  if (!err || typeof err !== "object") return {};
  const rec = err as Record<string, unknown>;
  const out: RawErrorJson = {};
  const message = pickString(rec, "message");
  if (message !== undefined) out.message = message;
  const statusCode = pickNumber(rec, "statusCode");
  if (statusCode !== undefined) out.statusCode = statusCode;
  const status = pickNumber(rec, "status");
  if (status !== undefined) out.status = status;
  const responseBody = pickString(rec, "responseBody");
  if (responseBody !== undefined) out.responseBody = responseBody;
  for (const key of ["lastError", "cause", "error"] as const) {
    const inner = rec[key];
    if (inner && typeof inner === "object") {
      out[key] = serializeRawError(inner, depth + 1);
    }
  }
  const errors = rec.errors;
  if (Array.isArray(errors)) {
    out.errors = errors
      .filter((e): e is Record<string, unknown> => !!e && typeof e === "object")
      .map((e) => serializeRawError(e, depth + 1));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Failure classification — decision point 2.
// ---------------------------------------------------------------------------

const AI_KINDS = new Set(["credits", "rate_limit", "auth", "model", "exhausted", "unknown"]);
const FAIL_KINDS = new Set(["auth", "request", "capacity", "dead", "other"]);

export type ClassifiedFailure = {
  failure: AiFailure;
  failKind: FailKind;
  /** Diagnostic raw text (for ?diag=1 failDetail), from whichever side answered. */
  raw: string;
  /** True only when the Rust answer was used (it agreed with TypeScript). */
  viaSidecar: boolean;
};

function isClassifyResponse(
  v: Record<string, unknown>,
): v is Record<string, unknown> {
  return (
    typeof v.kind === "string" &&
    AI_KINDS.has(v.kind) &&
    typeof v.failKind === "string" &&
    FAIL_KINDS.has(v.failKind) &&
    typeof v.message === "string" &&
    (v.status === null ||
      v.status === undefined ||
      (typeof v.status === "number" && Number.isFinite(v.status))) &&
    typeof v.raw === "string"
  );
}

/**
 * Classify a provider failure, via the sidecar when it is on and agrees
 * with TypeScript, otherwise in TypeScript. The TypeScript decision is
 * always computed (fallback + parity oracle); the Rust answer is used
 * only when kind/failKind/status/message all match it. A mismatch logs
 * a parity alarm and the TypeScript answer is used — the proven-live
 * behaviour wins until parity is proven.
 */
export async function classifyFailureViaSidecar(err: unknown): Promise<ClassifiedFailure> {
  const failure = describeAiError(err);
  const tsResult: ClassifiedFailure = {
    failure,
    failKind: toFailKind(failure.kind, err),
    raw: rawFailureText(err),
    viaSidecar: false,
  };
  const res = await postToSidecar("/classify-failure", { error: serializeRawError(err) });
  if (!res || !isClassifyResponse(res)) return tsResult;
  const rustFailure: AiFailure = {
    status:
      typeof res.status === "number" ? res.status : undefined,
    kind: res.kind as AiFailure["kind"],
    message: res.message as string,
  };
  const rustResult: ClassifiedFailure = {
    failure: rustFailure,
    failKind: res.failKind as FailKind,
    raw: res.raw as string,
    viaSidecar: true,
  };
  if (
    rustResult.failure.kind !== tsResult.failure.kind ||
    rustResult.failure.status !== tsResult.failure.status ||
    rustResult.failure.message !== tsResult.failure.message ||
    rustResult.failKind !== tsResult.failKind
  ) {
    console.error("[rust-harness] classification parity mismatch (using TS)", {
      ts: { kind: tsResult.failure.kind, failKind: tsResult.failKind },
      rust: { kind: rustResult.failure.kind, failKind: rustResult.failKind },
    });
    return tsResult;
  }
  console.error(
    `[rust-harness] classification via sidecar: kind=${rustResult.failure.kind} failKind=${rustResult.failKind}`,
  );
  return rustResult;
}

/**
 * Fire-and-forget classification for synchronous callbacks (the stream
 * onError handlers must return a message string immediately, so they
 * cannot await). The caller applies the TypeScript decision
 * synchronously first; this overwrites the recorded fields with the
 * Rust decision only if it lands before the attempt loop reads them —
 * and only ever with a decision that agreed with TypeScript, so the
 * overwrite is semantically a no-op. Its purpose is live proof that the
 * sidecar path works, not a different decision.
 */
export function classifyFailureViaSidecarSoon(
  err: unknown,
  apply: (result: ClassifiedFailure) => void,
): void {
  void classifyFailureViaSidecar(err).then(apply).catch(() => undefined);
}

// ---------------------------------------------------------------------------
// Provider selection — decision point 1.
// ---------------------------------------------------------------------------

export type SelectProviderInput = {
  routeClass: RouteClass;
  candidates: ProviderCandidateInput[];
  health: Record<string, ProviderHealthInput>;
  now?: number;
  maxAttempts?: number;
  preferCapability?: boolean;
};

function isRankedEntry(v: unknown): v is Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.id === "string" &&
    typeof r.tier === "string" &&
    ["healthy", "unknown", "failed", "cooling-down", "unsupported", "not-configured"].includes(
      r.tier,
    ) &&
    typeof r.ms === "number" &&
    typeof r.selectable === "boolean" &&
    typeof r.reason === "string"
  );
}

function isSelectResponse(v: Record<string, unknown>): boolean {
  if (!(v.best === null || typeof v.best === "string")) return false;
  if (
    !Array.isArray(v.attempts) ||
    !v.attempts.every((a) => typeof a === "string")
  )
    return false;
  if (!Array.isArray(v.ranked) || !v.ranked.every(isRankedEntry)) return false;
  if (
    !Array.isArray(v.excluded) ||
    !v.excluded.every(
      (e) =>
        !!e &&
        typeof e === "object" &&
        !Array.isArray(e) &&
        typeof (e as Record<string, unknown>).id === "string" &&
        typeof (e as Record<string, unknown>).reason === "string",
    )
  )
    return false;
  return typeof v.noHealthyProvider === "boolean" && typeof v.reason === "string";
}

function sameSelection(a: BestProviderSelection, b: BestProviderSelection): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Pick the best provider, via the sidecar when it is on and agrees with
 * TypeScript, otherwise in TypeScript. The same `now` is passed to both
 * sides so staleness windows are judged identically — selection is
 * time-sensitive, and two different "nows" would be a false mismatch.
 */
export async function selectBestProviderViaSidecar(
  input: SelectProviderInput,
): Promise<BestProviderSelection> {
  const now = input.now ?? Date.now();
  const maxAttempts = input.maxAttempts ?? MAX_BEST_PROVIDER_ATTEMPTS;
  const tsResult = selectBestProvider({
    routeClass: input.routeClass,
    candidates: input.candidates,
    health: input.health,
    now,
    maxAttempts,
    preferCapability: input.preferCapability ?? false,
  });
  const res = await postToSidecar("/select-provider", {
    routeClass: input.routeClass,
    candidates: input.candidates,
    health: input.health,
    now,
    maxAttempts,
    preferCapability: input.preferCapability ?? false,
  });
  if (!res || !isSelectResponse(res)) return tsResult;
  const rustResult = res as unknown as BestProviderSelection;
  if (!sameSelection(tsResult, rustResult)) {
    console.error("[rust-harness] selection parity mismatch (using TS)", {
      ts: { best: tsResult.best, attempts: tsResult.attempts },
      rust: { best: rustResult.best, attempts: rustResult.attempts },
    });
    return tsResult;
  }
  console.error(`[rust-harness] selection via sidecar: ${rustResult.reason}`);
  return rustResult;
}
