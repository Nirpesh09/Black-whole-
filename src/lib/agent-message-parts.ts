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

/**
 * True when the drain's file-write counter moved forward since the previous
 * poll. The counter (progress.filesVersion) increments on EVERY file write
 * the drain observes — not just on a new path — so it catches the case
 * newlyTouchedFiles cannot see: a run that rewrites the SAME file in
 * chunks. The Normal Agent builds index.html that way (write_file chunks
 * +58, +116, +82, then +1/−1 patches), so the path set never grows after
 * the first chunk and the preview refresh fired exactly once — for the
 * first chunk, a bare shell that renders blank white — while the finished
 * page sat in the database (2026-12-07 Max live test: preview blank until
 * the workspace was reloaded, which re-fetched the final preview_html).
 * Only forward movement counts: a stale/older value (a poll that arrived
 * out of order) never fires. A missing baseline fires when the counter is
 * already past zero, so a resumed run refreshes the preview to its
 * current content on the first poll.
 */
export function filesVersionChanged(prev: unknown, next: unknown): boolean {
  if (typeof next !== "number" || !Number.isFinite(next)) return false;
  if (typeof prev !== "number" || !Number.isFinite(prev)) return next > 0;
  return next > prev;
}

/**
 * Parts of an ERRORED invocation's assistant message worth persisting to
 * history — the retry's evidence that work already happened.
 *
 * build-chat's onFinish error branch used to keep ONLY data-research +
 * reasoning parts, dropping every tool-* part on ANY invocation ending in
 * error/retry. A round that wrote files and then died on a stream error
 * therefore left NO file-write evidence in history: the retry's messages
 * showed the prompt + error notices + research, but no build_website /
 * write_file calls — so the retried run's own thinking concluded it had
 * "no prior context or partial" work and re-did 30 research rounds + 15
 * file reads (2026-12-05 Max live test). Worse, the stripped error
 * message is then a BARE failure notice, which compactAgentHistory drops
 * from the model-visible history entirely (isFailureNotice) — the research
 * riding on it went too.
 *
 * Only COMPLETED tool calls are kept (state output-available /
 * output-error) — the same rule the client applies when sending
 * (withoutDanglingToolCalls): a call whose output never arrived proves
 * nothing and would render as a stuck step. Completed calls survive
 * compaction (hasNonText: a tool-* part is not text and not data-*, so
 * the message is no longer a bare failure notice), and the server-side
 * sanitizers (sanitizeHistory / pairToolCalls) drop any dangling halves
 * at model-message conversion, so persisting them is safe.
 *
 * The failed round's task list (data-tasks) and run summary (data-summary)
 * are kept too: the UI reads the PERSISTED parts after the run ends — the
 * floating task card (latestTasks) and the run headline (runHeadline) both
 * read them. Dropping them left a failed run's final state invisible: the
 * 2026-12-06 Max live test ended with all 5 tasks done and 2 files written,
 * yet the header counter read 0/5 and the summary counted 6 files (write
 * operations) instead of 2 (distinct paths), because the persisted error
 * message carried neither the final task list nor the deduped summary.
 * data-* parts do not change the failure-notice classification (hasNonText
 * ignores them), so this keeps the model's view exactly as it was — the
 * parts are for the UI, not the model.
 */
export function keepErrorHistoryParts(parts: AnyPart[]): AnyPart[] {
  return (parts ?? []).filter((p) => {
    if (!p || typeof p.type !== "string") return false;
    if (
      p.type === "data-research" ||
      p.type === "reasoning" ||
      p.type === "data-tasks" ||
      p.type === "data-summary"
    )
      return true;
    if (p.type.startsWith("tool-")) {
      return p.state === "output-available" || p.state === "output-error";
    }
    return false;
  });
}
