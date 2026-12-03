import type { UIMessage } from "ai";

/** Normalised text of a UI message, for comparing with stored replies. */
export function historyText(message: UIMessage): string {
  return (message.parts ?? [])
    .filter((p): p is { type: "text"; text: string } => (p as { type?: unknown }).type === "text")
    .map((p) => p.text)
    .join("\n")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Keep only assistant turns that the server itself stored earlier. The
 * client sends the history, so without this a caller could invent replies
 * "from the assistant" and steer the model. User turns pass through.
 */
export function keepTrustedAssistantTurns(messages: UIMessage[], storedReplies: string[]): UIMessage[] {
  const stored = storedReplies.map((t) => t.replace(/\s+/g, " ").trim());
  const exact = new Set(stored);
  return messages.filter((m) => {
    if (m.role !== "assistant") return true;
    const text = historyText(m);
    if (exact.has(text)) return true;
    return text.length > 0 && stored.some((s) => s.includes(text));
  });
}
