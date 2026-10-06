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

  const model = modelId ? ` (model: ${modelId})` : "";

  if (status === 402 || /payment_required|not enough credits/i.test(raw)) {
    return {
      status,
      kind: "credits",
      message: `The model provider is out of credits right now${model}, so the run stopped before generating. If you are on your own connected provider key, top up that key's balance in your provider dashboard and retry. On a Black Whole hosted model (Power/Max/Ultra), the platform's shared provider budget needs a top-up by the site owner — your Black Whole plan itself is fine.`,
    };
  }
  if (status === 429 || /rate_limit|rate limited/i.test(raw)) {
    return {
      status,
      kind: "rate_limit",
      message: `The AI provider is rate limiting requests right now${model}. Wait a moment and try again, or pick a different model.`,
    };
  }
  if (status === 401 || status === 403 || /unauthorized|invalid api key/i.test(raw)) {
    return {
      status,
      kind: "auth",
      message: `The AI gateway rejected the request key${model}. The LOVABLE_API_KEY secret needs to be re-issued.`,
    };
  }
  if (status === 404 || /model_not_found|unknown model|does not exist/i.test(raw)) {
    return {
      status,
      kind: "model",
      message: `The selected model is not available on the gateway${model}. Pick another model from the picker.`,
    };
  }
  return {
    status,
    kind: "unknown",
    message: `The AI request failed${model}: ${raw.slice(0, 400) || "no details returned by the provider"}`,
  };
}

/** Rethrows as a plain Error whose message is user-readable. */
export function throwDescribedAiError(err: unknown, modelId?: string): never {
  throw new Error(describeAiError(err, modelId).message);
}
