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

/**
 * Paths that appear in the drain's `progress.filesTouched` now but were not
 * there on the previous poll. The background run's only live message is the
 * synthetic one built by renderProgress, whose parts are reasoning /
 * data-timeline / data-tasks / text — never tool-write_file — so the
 * latestWrittenFileKey scan above can NEVER fire mid-run for a background
 * drain (2026-12-05 Max live test: files written, preview stuck on
 * "Building your site…" until the run ended). The poll loop already
 * fetches progress.filesTouched every 2s; diffing it here is the signal
 * that tells the workspace to refetch the project row and hydrate the
 * saved preview_html while the run is still live. Tolerant of nulls and
 * of non-string entries; order is first-seen order.
 */
export function newlyTouchedFiles(
  prev: unknown,
  next: unknown,
): string[] {
  const before = new Set(
    (Array.isArray(prev) ? prev : []).filter((p): p is string => typeof p === "string"),
  );
  const out: string[] = [];
  for (const p of Array.isArray(next) ? next : []) {
    if (typeof p !== "string" || !p || before.has(p) || out.includes(p)) continue;
    out.push(p);
  }
  return out;
}
