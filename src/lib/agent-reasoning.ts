// Reads the model's real reasoning and the run's real intent classification out
// of a streamed agent run.
//
// Pure logic, kept out of the component file so ThinkingStream exports only
// components (React fast refresh). Nothing here invents content: if the model
// produced no reasoning, the result is an empty string and the UI renders nothing
// rather than fabricating plausible-looking thoughts.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyPart = any;

/** Concatenate every real reasoning part in the message, in stream order. */
export function reasoningFromParts(parts: AnyPart[]): string {
  return (parts ?? [])
    .filter((p) => p?.type === "reasoning" && typeof p.text === "string")
    .map((p) => p.text as string)
    .join("\n")
    .trim();
}

/** The classified intent the run really opened with, from `data-classify`. */
export function intentFromParts(parts: AnyPart[]): {
  intent: string;
  label: string;
  confidence: number;
} | null {
  for (const part of parts ?? []) {
    if (part?.type !== "data-classify" || !part?.data) continue;
    const data = part.data as { intent?: string; path?: string; confidence?: number };
    if (!data.intent) continue;
    return {
      intent: data.intent,
      label: data.path ?? data.intent,
      confidence: typeof data.confidence === "number" ? data.confidence : 0,
    };
  }
  return null;
}
