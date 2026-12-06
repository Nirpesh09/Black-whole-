// Turns raw AI Gateway / provider failures into a clear, honest message the
// builder can show the user. Never invents a cause — it reports what the
// provider actually returned.

function pick(err: unknown, key: string): unknown {
  return err && typeof err === "object" ? (err as Record<string, unknown>)[key] : undefined;
}

export type AiFailure = {
  /** HTTP status when the provider returned one. */
  status?: number;
  /** Short machine tag: credits | rate_limit | auth | model | exhausted | unknown */
  // "exhausted" is a provider's daily allowance being used up (one
  // Coarena pool key's $5/day allowance, a free-tier key's daily quota):
  // unlike "rate_limit" it will NOT clear by waiting a minute — it clears
  // at the provider's next reset, so the message must say so instead of
  // "try again later". It is NOT transient (see isTransientAiFailure):
  // retrying before the reset is pointless.
  kind: "credits" | "rate_limit" | "auth" | "model" | "exhausted" | "unknown";
  /** Human message safe to show in chat. */
  message: string;
};

/**
 * The real error under the AI SDK's wrappers.
 *
 * The SDK retries a failed provider call (3 attempts) and wraps the
 * real failure in a RetryError ("Failed after 3 attempts. Last error:
 * ..."). The wrapper itself carries no statusCode, and its message is
 * the wrapper's own text, so reading only the top level degrades every
 * retried failure to "unknown" and the user gets the generic "Agent
 * chat failed, try again later." Walk down through lastError / errors[]
 * / cause / error to the innermost failure and collect the status code
 * and message text from every level, so the real reason survives.
 *
 * RetryError shape (ai v6): { reason, lastError, errors: Array<unknown> }.
 * APICallError shape: { statusCode, status, responseBody, message }.
 */
export function unwrapProviderError(err: unknown): {
  innermost: unknown;
  status?: number;
  text: string;
} {
  const texts: string[] = [];
  let status: number | undefined;
  let current: unknown = err;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth++) {
    const rec = current as Record<string, unknown>;
    const candidateStatus = Number(rec.statusCode ?? rec.status);
    if (Number.isFinite(candidateStatus) && status === undefined) {
      status = candidateStatus;
    }
    if (typeof rec.responseBody === "string" && rec.responseBody) {
      texts.push(rec.responseBody);
    }
    if (current instanceof Error && current.message) {
      texts.push(current.message);
    } else if (typeof rec.message === "string" && rec.message) {
      texts.push(rec.message);
    }
    const next =
      rec.lastError ??
      (Array.isArray(rec.errors) ? rec.errors[rec.errors.length - 1] : undefined) ??
      rec.cause ??
      rec.error;
    if (!next || typeof next !== "object" || next === current) break;
    current = next;
  }
  if (typeof err === "string" && err) texts.push(err);
  return { innermost: current, status, text: texts.filter(Boolean).join(" ") };
}

/**
 * Is this failure the provider saying the MODEL ITSELF does not exist on
 * that backend (404, "unknown model", "model_not_found", "does not exist")?
 * Unlike a capacity blip or a prompt that is merely too big, this can never
 * heal by waiting: that model id will not start existing on that provider.
 * The provider is dead for this model until its key/model config changes
 * or a probe proves it healthy again — so the selector must exclude it for
 * a day, not re-pick it ten minutes later (see toFailKind "dead").
 *
 * Deliberately narrow: a 400 that only says "does not support" /
 * "unsupported" is a feature mismatch (e.g. this model cannot do tools),
 * not a dead model id — it stays kind "model" / failKind "request" and
 * keeps the 10-minute staleness, so a provider is never excluded for a
 * day over a request shape it might serve differently.
 */
export function isUnknownModelFailure(err: unknown): boolean {
  const { status, text } = unwrapProviderError(err);
  if (status === 404) return true;
  return /unknown model|model_not_found|does not exist|\b404\b/i.test(text);
}

/**
 * A provider that rejects the request because it cannot do tool calls
 * with this prompt shape ("does not support tools" / "tool calling is
 * not supported"). This is NOT an unknown model — the model id is fine,
 * the request shape is not — so it stays failKind "request" (see
 * isUnknownModelFailure), but the run can still be saved: retrying the
 * SAME model with only the essential tools often fits where the full
 * 30+ tool set did not. The 2026-12-05 Max live test died ~90s after
 * research on exactly this shape of 400: the pre-pass query-gen
 * succeeds on a tiny no-tools call, then the main streamText fails on
 * the same providers with the huge prompt (thinking + ~20k chars of
 * research + 30+ tool definitions), and the "too big" relief never
 * fires because the raw text matches no token-limit pattern — so all 6
 * attempts burn on the same prompt shape.
 */
export function isUnsupportedToolsError(raw: string): boolean {
  const text = String(raw ?? "");
  return /does not support (tools?|tool calling|function calling)|tools? (are |is )?not supported|tool calling (is )?not supported|unsupported (tool|function)/i.test(
    text,
  );
}

/**
 * Is this failure the provider saying the INPUT prompt itself exceeds the
 * model's context window ("maximum context length is 24000 tokens...
 * your prompt contains at least 24001 input tokens")? This is an
 * input-side overflow, not an output-side max_tokens rejection: shrinking
 * the output budget cannot help, because the prompt is what overflows —
 * only prompt-shrinking reliefs (essential-tools subset, trimmed
 * research) can save the attempt. Parses the window and the input-token
 * count the provider reports, so the relief can decide whether any room
 * is left at all. Returns null when the text carries no context-length
 * evidence (the raw is often a nested JSON string — "AiError: AiError:
 * {\"error\":{\"message\":\"This model's maximum context length...\"}}" —
 * so the patterns match on the joined text, not a parsed object).
 *
 * (2026-12-05 Max live test, diag on: the first run died ~90s after
 * research on exactly this shape — 24,001 input tokens against a 24,000
 * window, one token over — and the old "too big" relief burned both
 * attempts on an output-cap shrink that could never fix an input
 * overflow, then broke the loop before the tools-subset relief was ever
 * tried.)
 */
export function isContextLengthError(
  raw: string,
): { window: number | null; promptTokens: number | null } | null {
  const text = String(raw ?? "");
  const window = Number(
    /maximum context length is (\d+) tokens/i.exec(text)?.[1] ??
      /max_model_len\s*=\s*(\d+)/i.exec(text)?.[1] ??
      NaN,
  );
  if (Number.isFinite(window)) {
    const promptTokens = Number(
      /at least (\d+) input tokens/i.exec(text)?.[1] ??
        /contains at least (\d+) tokens/i.exec(text)?.[1] ??
        NaN,
    );
    return {
      window,
      promptTokens: Number.isFinite(promptTokens) ? promptTokens : null,
    };
  }
  // Looser phrasing with no numbers ("context length exceeded", "prompt
  // is too long"): still an input-side overflow — the prompt-shrinking
  // reliefs apply even though the exact window is unknown.
  if (
    /context (length|window).{0,30}(exceed|too (large|long|many)|over ?limit)|prompt (is )?too (large|long)|input tokens? exceed/i.test(
      text,
    )
  ) {
    return { window: null, promptTokens: null };
  }
  return null;
}

/**
 * Is this failure the provider saying the MODEL ITSELF is switched off /
 * disabled (HTTP 423, "has been disabled", "disabled from quotas")?
 * Unlike a capacity blip or a prompt that is merely too big, this can
 * never heal by waiting: that model will not start serving on that
 * provider until it is re-enabled — so the selector must exclude it for
 * a day, not re-pick it ten minutes later (see toFailKind "dead").
 *
 * Proven by the 2026-12-06 Max live test: Scaleway answered
 * {"error":{"code":423,"message":"This model has been disabled from
 * quotas or consumption limits..."}} and describeAiError fell through
 * to "unknown" (no branch matched 423 or "has been disabled"), so the
 * run kept re-picking the disabled model and dying on "Agent chat
 * failed" with no exclusion.
 */
export function isDisabledModelFailure(err: unknown): boolean {
  const { status, text } = unwrapProviderError(err);
  if (status === 423) return true;
  return /has been disabled|is disabled|disabled from (quotas|consumption)|turned off|no longer available/i.test(
    text,
  );
}

/**
 * Map a classified AI failure to the durable health kind build-chat records
 * against the provider. "dead" is new: a provider that answered "unknown
 * model" / 404 is permanently unusable for that model id — the run must
 * re-select a different provider (hard rejection) and the selector must
 * not re-pick it for 24h. Everything else keeps the previous mapping:
 * auth → 24h exclusion, model (request shape) → re-select now, 10-min
 * staleness, credits/rate_limit/exhausted → capacity, anything else →
 * "other".
 */
export function toFailKind(
  kind: string,
  err?: unknown,
): "auth" | "request" | "capacity" | "dead" | "other" {
  if (kind === "auth") return "auth";
  if (kind === "model")
    return isUnknownModelFailure(err) || isDisabledModelFailure(err) ? "dead" : "request";
  if (kind === "credits" || kind === "rate_limit" || kind === "exhausted")
    return "capacity";
  return "other";
}

export function describeAiError(err: unknown, modelId?: string): AiFailure {
  const { status: wrappedStatus, text: raw } = unwrapProviderError(err);
  const statusFromBody = Number(/"status"\s*:\s*(\d{3})/.exec(raw)?.[1] ?? NaN);
  const status = wrappedStatus ?? (Number.isFinite(statusFromBody) ? statusFromBody : undefined);

  // NOTE: user-facing messages NEVER name a model, mode, provider, or key.
  // Black Whole picks the model silently in the backend; surfacing any of
  // those names would break that promise (and raw provider bodies can carry
  // model ids and key fragments, so they are never echoed either).
  void modelId;

  // A 402 is a provider out of credits — but providers phrase it many
  // ways ("Insufficient credits", "insufficient_quota", "out of credits",
  // "credit balance", "quota exceeded"), and the status does not always
  // survive the SDK's RetryError wrapper. Match the wording too, or the
  // failure falls through to "unknown" — the generic "Agent chat failed"
  // with NO transient retry, so the run dies on the first overloaded
  // provider instead of moving to a backup. (2026-12-04 Spider-Verse:
  // a tiny "Plan only" request failed three times in a row exactly this
  // way, while the build run's classified 402s retried.)
  if (
    status === 402 ||
    /payment_required|not enough credits|insufficient[ _]?credits?|out of credits|credit balance|insufficient_quota|quota[ _]?exceeded|billing|hard limit/i.test(
      raw,
    )
  ) {
    return {
      status,
      kind: "credits",
      message:
        "The AI service is temporarily out of capacity, so the run stopped before generating. Please try again in a little while.",
    };
  }
  if (
    (status === 429 || status === undefined) &&
    /daily free limit|free limit reached|insufficient_quota|quota[ _]?exceeded|daily limit|usage limit|limit reached/i.test(
      raw,
    )
  ) {
    return {
      status,
      kind: "exhausted",
      message:
        "The AI service has reached its daily usage limit. Please try again after the limit resets.",
    };
  }
  if (status === 429 || /rate_limit|rate limited/i.test(raw)) {
    return {
      status,
      kind: "rate_limit",
      message: "The AI service is busy right now. Wait a moment and try again.",
    };
  }
  // An upstream 5xx / overload has NO branch above, so it used to fall
  // through to "unknown" — the generic message, and (because the kind was
  // unknown with no status) isTransientAiFailure could not see it as
  // transient either. A busy provider is transient by definition: say so.
  if (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /overloaded|service unavailable|temporarily unavailable|out of capacity|server is busy|bad gateway/i.test(
      raw,
    )
  ) {
    return {
      status,
      kind: "rate_limit",
      message: "The AI service is busy right now. Wait a moment and try again.",
    };
  }
  // A provider switching a model off ("… is turned off on the Coarena Model
  // API right now") — or disabling it from quotas (HTTP 423: "This model
  // has been disabled from quotas or consumption limits", Scaleway,
  // 2026-12-06 Max live test). This check sits BEFORE the auth branch on
  // purpose: the provider reports a switched-off model with an
  // auth-looking status, and the text — not the status — is what
  // identifies the real cause. The old pattern missed the Scaleway
  // wording ("has been disabled" contains "been disabled", not "is
  // disabled") and 423 matched no status branch at all, so the failure
  // fell through to "unknown" and the run kept re-picking the disabled
  // model.
  if (
    status === 423 ||
    /turned off|is disabled|has been disabled|disabled from (quotas|consumption)|no longer available/i.test(
      raw,
    )
  ) {
    return {
      status,
      kind: "model",
      message:
        "The requested model is unavailable right now. Please try again, or use Auto.",
    };
  }
  // A provider refusing the key itself ("access denied" /
  // "permission_denied" — 2026-12-05 Max live test: TeraCompute answered
  // "access denied", type permission_error, code
  // provider_permission_denied) will never serve this key/model by
  // waiting, so it gets the auth 24h exclusion like a bad key. The
  // status does not always survive the SDK's RetryError wrapper, so the
  // wording has to match too — without it the failure falls through to
  // "unknown" and the same dead provider is re-picked immediately.
  if (
    status === 401 ||
    status === 403 ||
    /unauthorized|invalid api key|permission[_ ]denied|access denied|forbidden/i.test(raw)
  ) {
    return {
      status,
      kind: "auth",
      message:
        "The AI service rejected the request. Please try again — if it keeps happening, contact support.",
    };
  }
  // A 400/422 is the provider refusing the REQUEST itself (unknown model
  // on that backend, tools/structured outputs it does not support, bad
  // request shape) — retrying the SAME provider can never succeed, so it
  // must not fall through to "unknown" ("Agent chat failed, try again
  // later."). Classifying it as a model failure demotes that provider and
  // lets the run move on to a backup instead of dying on a dead pick.
  // (The "too big" relief in build-chat still reads the raw text for
  // token-limit rejections, so this classification never blocks it.)
  if (
    status === 404 ||
    status === 400 ||
    status === 422 ||
    /model_not_found|unknown model|does not exist|invalid_request|bad request|does not support|not supported|unsupported/i.test(
      raw,
    )
  ) {
    return {
      status,
      kind: "model",
      message: "The AI service couldn't serve that request. Please try again.",
    };
  }
  return {
    status,
    kind: "unknown",
    message: "Agent chat failed, try again later.",
  };
}

/**
 * Was this failure a temporary one (busy provider, network blip, upstream
 * 5xx) that a later attempt of the SAME work can survive, rather than a
 * configuration error (bad key, missing model) that never heals by itself?
 *
 * The build agent uses this to keep a run alive: a transient mid-run failure
 * is retried from the last checkpoint instead of ending the user's build.
 */
export function isTransientAiFailure(
  failure: Pick<AiFailure, "kind" | "status">,
  raw?: string,
): boolean {
  if (failure.kind === "rate_limit" || failure.kind === "credits") return true;
  const status = failure.status;
  if (status && status >= 500 && status <= 599) return true;
  if (status === 408 || status === 425) return true;
  const text = String(raw ?? "");
  return /timeout|timed out|aborted|abort|socket|ECONNRESET|ETIMEDOUT|EPIPE|fetch failed|network|overloaded|premature close|stream (?:ended|closed|error)|empty response|no content|UND_ERR|terminated|connection/i.test(
    text,
  );
}

/**
 * Scrub any text that will be stored on a user-visible record (run errors,
 * timeline lines) so model ids, mode ids, provider names, and key fragments
 * can never reach the user through it. Raw provider/upstream error text goes
 * in; plain, identity-free text comes out.
 */
const IDENTITY_PATTERNS: Array<[RegExp, string]> = [
  [/\(model:\s*[^)]*\)/gi, ""],
  [/\b(?:gpt|glm|claude|qwen|gemini|deepseek|llama|mistral|beam)[-\w.:/]*/gi, "the AI service"],
  [/\b(?:power|max|ultra|glm|vercel|xkiro)\b(?=\s+(?:mode|model|pool))/gi, "the AI service"],
  [/\b(?:openai|anthropic|z\.ai|agentrouter|apmix|dahl|groq|nvidia|lovable ai)\b/gi, "Black Whole"],
  [/\bvercel\b/gi, "the AI service"],
  [/\bAI gateway\b/gi, "AI service"],
  [/\b[A-Z][A-Z0-9_]{2,}_API_KEY\b/g, "service key"],
  [/service key secret needs to be re-issued/gi, "service key is unavailable"],
  [/\b(?:sk|vck|apx|dahl|gsk)-?[A-Za-z0-9_-]{10,}\b/g, "[key]"],
  [/https?:\/\/(?:ai-gateway|api)\.[^\s"')]+/gi, "the AI service"],
];

export function sanitizeUserText(text: string, maxLen = 300): string {
  let out = String(text ?? "");
  for (const [pattern, replacement] of IDENTITY_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out
    .replace(/\s+/g, " ")
    .replace(/\s+([:.,])/g, "$1")
    .trim()
    .slice(0, maxLen);
}

/**
 * The raw provider text behind a failure, for diagnostics (?diag=1).
 * The SDK wraps failures (RetryError / AiError JSON-string bodies), so the
 * useful text is usually NESTED (lastError / errors[] / cause) — the
 * top-level message alone is often empty or just the wrapper's own text
 * ("Failed after 3 attempts..."). Walk the wrappers first, exactly like
 * describeAiError does, so the raw cause survives even when the top level
 * carries nothing (2026-12-06 Max live test: the final message failed
 * with "Agent chat failed" and NO "— raw:" line anywhere, even with
 * ?diag=1 — every failure's top-level text was empty, so failDetail was
 * "" and every downstream gate dropped it). Capped at 600 chars; never
 * shown unless the owner asked for diagnostics, and always passed through
 * sanitizeUserText before it reaches a record.
 */
export function rawFailureText(error: unknown): string {
  const unwrapped = unwrapProviderError(error).text;
  if (unwrapped) return unwrapped.slice(0, 600);
  const top = [
    typeof (error as { responseBody?: unknown })?.responseBody === "string"
      ? String((error as { responseBody?: string }).responseBody)
      : "",
    error instanceof Error ? error.message : String(error ?? ""),
  ]
    .filter(Boolean)
    .join(" ");
  if (top) return top.slice(0, 600);
  // Still nothing: say so and name the shape, so ?diag=1 never goes
  // silent again — an empty error object IS the diagnosis (the provider /
  // SDK produced no error text at all), and the next failure of the same
  // kind is diagnosable from the client instead of a bare generic line.
  if (error === undefined) return "stream failed with no error object";
  if (error === null) return "stream failed with a null error";
  if (error instanceof Error) return `stream failed: ${error.name || "Error"} with no message`;
  if (typeof error === "string") return "stream failed with an empty error string";
  return `stream failed: ${typeof error} error with no message`;
}

/**
 * The terminal error for a run that died AFTER its transient retries ran
 * out. The drain's retry signal used to carry only {message}, so the
 * exhaustion path settled the run failed with the bare generic message
 * ("Agent chat failed, try again later.") and no raw cause — even though
 * build-chat had the raw text on every one of those failures (2026-12-05
 * Max live test: two visible "retrying from where it stopped" flashes,
 * then a stop with no provider/status/raw error anywhere). The raw text
 * rides the retry signal now; this appends it, sanitized, when present.
 */
export function terminalRetryError(message: string, failDetail?: string | null): string {
  const raw = typeof failDetail === "string" ? failDetail.trim() : "";
  if (!raw) return message;
  return `${message} — raw: ${sanitizeUserText(raw, 200)}`;
}

/**
 * The " — raw: …" suffix for a retry timeline line, or "" when there is
 * no raw detail. The drain's retry lines used to show only the generic
 * message ("↻ Agent chat failed — retrying from where it stopped") even
 * when the retry signal carried the raw text — the data-run-error line
 * rendered it, the data-run-retry line never did (2026-12-06 Max live
 * test: every retry notice was plain text).
 */
export function retryRawSuffix(failDetail?: string | null): string {
  const raw = typeof failDetail === "string" ? failDetail.trim() : "";
  if (!raw) return "";
  return ` — raw: ${sanitizeUserText(raw, 160)}`;
}

/** Rethrows as a plain Error whose message is user-readable. */
export function throwDescribedAiError(err: unknown, modelId?: string): never {
  throw new Error(describeAiError(err, modelId).message);
}
