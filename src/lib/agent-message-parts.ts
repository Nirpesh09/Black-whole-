// Pure helpers over streamed chat message parts, kept out of the component
// files so they are unit-testable. Nothing here invents content: when no
// part matches, the result is null and the UI renders nothing.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyMessage = any;

/** The latest structured research block (data-research) in a message's parts. */
export function latestResearchData(parts: AnyPart[]): AnyPart["data"] | null {
  for (let i = (parts ?? []).length - 1; i >= 0; i--) {
    const p = parts[i];
    if (p?.type === "data-research" && p?.data && typeof p.data === "object") {
      return p.data;
    }
  }
  return null;
}

/**
 * The latest successful write_file output across all messages, as a stable
 * key (`<messageId>:<toolCallId>`), or null when no file was written yet.
 * The preview uses it to notice a write_file run — the Normal Agent's
 * primary write path, which the old build-push effect never watched
 * (it only scanned for tool-build_website outputs, so a write_file run
 * never reached the preview mid-run).
 */
export function latestWrittenFileKey(messages: AnyMessage[]): string | null {
  for (let i = (messages ?? []).length - 1; i >= 0; i--) {
    const m = messages[i];
    if (!m || m.role !== "assistant") continue;
    const parts = (m.parts ?? []) as AnyPart[];
    for (let j = parts.length - 1; j >= 0; j--) {
      const p = parts[j];
      if (
        p?.type === "tool-write_file" &&
        p?.state === "output-available" &&
        p?.output?.written === true
      ) {
        return `${m.id ?? ""}:${p.toolCallId ?? ""}`;
      }
    }
  }
  return null;
}
