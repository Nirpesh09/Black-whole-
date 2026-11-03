// Turns raw AI Gateway / provider failures into a clear, honest message the
// builder can show the user. Never invents a cause — it reports what the
// provider actually returned.

function pick(err: unknown, key: string): unknown {
  return err && typeof err === "object" ? (err as Record<string, unknown>)[key] : undefined;
}

export type AiFailure = {
  /** HTTP status when the provider returned one. */
  status?: number;
  /** Short machine tag: credits | rate_limit | auth | model | unknown */
  kind: "credits" | "rate_limit" | "auth" | "model" | "unknown";
  /** Human message safe to show in chat. */
  message: string;
};

export function describeAiError(err: unknown, modelId?: string): AiFailure {
  const raw = [
    typeof pick(err, "responseBody") === "string" ? (pick(err, "responseBody") as string) : "",
    err instanceof Error ? err.message : String(err ?? ""),
  ]
    .filter(Boolean)
    .join(" ");

  const statusFromField = Number(pick(err, "statusCode") ?? pick(err, "status"));
  const statusFromBody = Number(/"status"\s*:\s*(\d{3})/.exec(raw)?.[1] ?? NaN);
  const status = Number.isFinite(statusFromField)
    ? statusFromField
    : Number.isFinite(statusFromBody)
      ? statusFromBody
      : undefined;

  // NOTE: user-facing messages NEVER name a model, mode, provider, or key.
  // Black Whole picks the model silently in the backend; surfacing any of
  // those names would break that promise (and raw provider bodies can carry
  // model ids and key fragments, so they are never echoed either).
  void modelId;

  if (status === 402 || /payment_required|not enough credits/i.test(raw)) {
    return {
      status,
      kind: "credits",
      message:
        "The AI service is temporarily out of capacity, so the run stopped before generating. Please try again in a little while.",
    };
  }
  if (status === 429 || /rate_limit|rate limited/i.test(raw)) {
    return {
      status,
      kind: "rate_limit",
      message: "The AI service is busy right now. Wait a moment and try again.",
    };
  }
  if (status === 401 || status === 403 || /unauthorized|invalid api key/i.test(raw)) {
    return {
      status,
      kind: "auth",
      message:
        "The AI service rejected the request. Please try again — if it keeps happening, contact support.",
    };
  }
  if (status === 404 || /model_not_found|unknown model|does not exist/i.test(raw)) {
    return {
      status,
      kind: "model",
      message: "The AI service couldn't serve that request. Please try again.",
    };
  }
  return {
    status,
    kind: "unknown",
    message: "The AI request failed. Please try again.",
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

/** Rethrows as a plain Error whose message is user-readable. */
export function throwDescribedAiError(err: unknown, modelId?: string): never {
  throw new Error(describeAiError(err, modelId).message);
}
