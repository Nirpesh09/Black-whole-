/**
 * Run health — pure, testable rules for deciding whether an agent round
 * actually did anything and how a failure should be described to the user.
 *
 * Why this exists: a round that returns prose but runs no command and writes
 * no file still looked "unfinished" to the drain, so it nudged the model again
 * and again, then failed with the generic "Agent chat failed, try again later."
 * The user saw three continuation rounds, zero files, zero commands and no
 * reason. These helpers make "no work happened" an explicit, bounded state.
 */

export type FailureCategory =
  | "auth_expired"
  | "credits"
  | "rate_limit"
  | "provider_unavailable"
  | "tool_failed"
  | "network_interrupted"
  | "no_actions"
  | "recovery_unsuccessful";

export type CategorizedFailure = { category: FailureCategory; message: string };

/** Sanitize before anything is persisted or shown: no tokens, no keys. */
export function sanitizeDetail(raw: string, limit = 300): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(/\beyJ[A-Za-z0-9._-]{10,}/g, "[token]")
    .replace(/\b(sk|pk|sb)_[A-Za-z0-9_-]{8,}/g, "[key]")
    .slice(0, limit);
}

/**
 * Map a real failure string to a category the user can act on. Only patterns
 * the code actually produces are matched; anything else stays honest as
 * "recovery_unsuccessful" rather than pretending to know.
 */
export function categorizeRunFailure(raw: string): CategorizedFailure {
  const text = String(raw ?? "");
  if (/\b401\b|unauthor|session expired|jwt|token (?:expired|invalid)/i.test(text)) {
    return {
      category: "auth_expired",
      message:
        "Your session expired while the agent was working. Reload the page, sign in again, then retry — the project and its files are intact.",
    };
  }
  if (/\b402\b|credits?/i.test(text)) {
    return {
      category: "credits",
      message: "You are out of build credits. Add credits or switch plan, then retry.",
    };
  }
  if (/\b429\b|rate.?limit|too many requests/i.test(text)) {
    return {
      category: "rate_limit",
      message: "The model provider is rate limiting this account. Wait a moment, then retry.",
    };
  }
  if (/\b5\d\d\b|bad gateway|service unavailable|overloaded|provider/i.test(text)) {
    return {
      category: "provider_unavailable",
      message:
        "The model provider was unavailable or busy. Retry in a moment, or switch to another model.",
    };
  }
  if (/no actions|no commands|no files/i.test(text)) {
    return {
      category: "no_actions",
      message:
        "The agent replied without running anything: no commands, no file changes. That is usually the model returning no tool calls — switch model or reconnect your provider key, then retry.",
    };
  }
  if (/tool|write_file|apply_patch|command failed|exit code/i.test(text)) {
    return {
      category: "tool_failed",
      message:
        "A tool failed while the agent was working. The error is below; retrying resumes from where it stopped.",
    };
  }
  if (/could not reach|network|fetch failed|econn|socket|timeout|timed out/i.test(text)) {
    return {
      category: "network_interrupted",
      message:
        "The connection to the agent was interrupted. Retry to resume from the last checkpoint.",
    };
  }
  return {
    category: "recovery_unsuccessful",
    message: "The run could not finish. Retry to resume from where it stopped.",
  };
}

/** A round did real work only if it acted, not merely talked. */
export function roundMadeProgress(input: {
  actions: number;
  files: number;
  commands: number;
}): boolean {
  return input.actions > 0 || input.files > 0 || input.commands > 0;
}

/**
 * Two consecutive silent rounds is enough evidence: continuing further only
 * burns model turns and credits on a run that is producing nothing.
 */
export const MAX_NO_PROGRESS_ROUNDS = 2;

export function shouldStopForNoProgress(noProgressRounds: number): boolean {
  return noProgressRounds >= MAX_NO_PROGRESS_ROUNDS;
}

/**
 * How a round updates the consecutive-silent-round counter.
 * - A round that did real work resets it to 0.
 * - A round that ended on a transient provider failure (out of capacity,
 *   rate-limited, dropped stream) PAUSES it — but ONLY when the round
 *   never got to act at all (no tool calls before the failure): the
 *   agent never got the chance to do anything, so it is a FAILED round,
 *   not a silent one, and must not consume the no-progress budget. A
 *   transient round that DID act and still produced no files and no
 *   commands increments like any other silent one. (The old rule reset to 0, so a silent round (1/2) followed
 *   by a transient round went back to 0 and the next silent round showed
 *   (1/2) again forever: the 2026-12-05 Max live test never reached
 *   (2/2) across 15 minutes of looping because its 4 tool failures,
 *   busy provider and dropped connection kept resetting the counter
 *   between silent rounds. Pausing keeps the 2026-12-04 Spider-Verse
 *   fix — a capacity round is not blamed as stalling — while letting
 *   the second genuinely silent round stop the run.)
 * - A genuinely silent round (no actions, files, or commands, and no
 *   failure) increments it.
 */
export function nextNoProgressRounds(input: {
  actions: number;
  files: number;
  commands: number;
  transientFailure: boolean;
  current: number;
  /** Any tool call went out this round (work or not). Defaults false. */
  hadToolCalls?: boolean;
  /**
   * This round proposed a plan the user must approve (plan mode). A
   * proposed plan IS the plan run's deliverable — the round did its job,
   * so it resets the counter instead of counting as silent. Without
   * this, every plan-mode round is "no actions" by construction (plan
   * mode writes no files and runs no commands), so the first round
   * shows (1/2) and the second fails the run with "no actions across
   * two rounds" — the 2026-12-06 Plan-mode live failure, where the
   * agent proposed the plan exactly as instructed and the drain killed
   * the run for it.
   */
  planProposed?: boolean;
}): number {
  // A proposed plan is progress: the round delivered what plan mode is for.
  if (input.planProposed) return 0;
  // Work that landed resets the counter even when the stream later died
  // mid-round: the files/commands are on disk, so the run did progress.
  if (roundMadeProgress(input)) return 0;
  // A transient failure on a round that never acted pauses the counter
  // (the agent never got the chance to do anything — the 2026-12-04
  // Spider-Verse protection). A transient failure AFTER the round acted
  // (tool calls went out, e.g. 25 web_search calls, still no files and
  // no commands) is a genuinely unproductive round: it increments. The
  // old rule paused on ANY transient failure, so a research round that
  // searched for minutes and then died on a stream error never advanced
  // the counter — the 2026-12-05 Max live test looped on post-build
  // research for 15 minutes with the counter stuck.
  if (input.transientFailure && !input.hadToolCalls) return input.current;
  return input.current + 1;
}

/**
 * Tools that do real work — write a file, run a check or a command, verify
 * a preview, build the site. Reading is not work: a round that only
 * re-reads files the model already read (read_file, list_files, web_search,
 * fetch_url, ...) changed nothing and verified nothing, so it must NOT
 * count as progress.
 *
 * Why this exists (2026-12-05 Max live test): the drain counted EVERY tool
 * call as an action, so a round with 58 "Reading project files…" stages
 * counted as full progress and the two-round no-progress stop never fired
 * — the run looped on reads for 14 minutes with no writes and no finish.
 * Only work tools reset the silent-round counter now.
 *
 * generate_image is deliberately NOT here: it persists no file into the
 * project, runs no check and no command — it returns a URL the model may
 * or may not use later. A round that only generated an image wrote nothing
 * and verified nothing, so it is silent for build purposes; when the
 * image lands in a written file, that write_file call counts as progress.
 * (2026-12-05 Max live test: generate_image calls between silent rounds
 * kept resetting the counter while zero files were written.)
 */
export const WORK_TOOL_NAMES: ReadonlySet<string> = new Set([
  "write_file",
  "apply_patch",
  "build_website",
  "run_checks",
  "verify_preview",
  "run_command",
  "run_tests",
  "install_packages",
  "run_dev_server",
]);

export function isWorkTool(toolName: string | null | undefined): boolean {
  if (!toolName) return false;
  return WORK_TOOL_NAMES.has(toolName);
}

/** Count only the work-tool calls in a round's tool names. */
export function countWorkActions(toolNames: ReadonlyArray<string | null | undefined>): number {
  let n = 0;
  for (const name of toolNames) if (isWorkTool(name)) n += 1;
  return n;
}

/**
 * Post-verification tool bound (2026-12-05 Max live test): after the build
 * is verified, the model must close out (reflect, close tasks, final
 * audit) instead of researching or re-reading forever. The run verified
 * at ~5m29s and then did 36 more research calls + 22 file re-reads in the
 * same stream and sat in "Thinking" for 5 minutes — the capabilityBlock
 * research mandate has no "stop after verification" clause, and the "two
 * empty searches" bound never fires when searches return results. The
 * bound is server-side (prepareStep activeTools), so a model that ignores
 * the prompt still cannot keep researching.
 *
 * The bound only arms after EXPLICIT verification (run_checks /
 * verify_preview): autoCheck also sets checksOk after every write, and
 * arming on that alone would block legitimate post-build work (e.g.
 * run_command to execute an image-generation script the model just
 * wrote). Once armed, only close-out tools stay available: update_tasks
 * (close the plan), reflect_on_run (once, the end-of-work lessons),
 * verify_preview (once, the final audit), run_checks (re-verify; if it
 * fails, checksOk goes false and the bound disarms so the model can fix
 * what it found). Returns null when the bound does not apply (no
 * restriction); otherwise the allowed tool names, filtered to tools
 * actually present in this attempt's set.
 */
export function allowedToolsAfterVerification(input: {
  checksOk: boolean | null;
  filesWritten: boolean;
  verifyCalled: boolean;
  reflectCalled: boolean;
  verifyPreviewCalled: boolean;
  availableTools: ReadonlyArray<string>;
}): ReadonlyArray<string> | null {
  if (input.checksOk !== true) return null;
  if (!input.filesWritten) return null;
  if (!input.verifyCalled) return null;
  const wanted = [
    "update_tasks",
    ...(input.reflectCalled ? [] : ["reflect_on_run"]),
    ...(input.verifyPreviewCalled ? [] : ["verify_preview"]),
    "run_checks",
  ];
  const available = new Set(input.availableTools);
  return wanted.filter((name) => available.has(name));
}

/**
 * Should a failed stream end as a drain retry (data-run-retry) instead of
 * a fatal run error (data-run-error)?
 *
 * Why this exists (2026-12-05 Max live test): the retry run wrote
 * styles.css + index.html, survived several mid-run tool failures, then
 * died at 5m 49s with "Agent chat failed, try again later." — a stream
 * error `describeAiError` could not classify ("unknown") and
 * `isTransientAiFailure` could not rescue (the raw text matched none of
 * its patterns). The attempt loop broke, the drain saw a non-transient
 * error and settled the run failed — even though the drain's 10-retry
 * transient budget was unspent and the next round would have re-selected
 * a different provider (the failed one is excluded for 10 min). A single
 * unclassifiable mid-stream failure was fatal by construction.
 *
 * The rule: a failure the code already knows is transient retries, as
 * before. An UNCLASSIFIABLE ("unknown" → failKind "other") STREAM error
 * also retries: "unknown" means we do not know what happened, and the
 * honest response to not-knowing is to retry from the last checkpoint —
 * the drain retries at most 10 times with backoff, and only a failure
 * that survives every retry settles the run failed. Known-permanent
 * failures (auth, dead model, bad request shape, capacity is already
 * transient) keep their current behaviour.
 *
 * The prose-only case is NOT a stream error: the provider answered, it
 * just returned no tool calls — deterministic, retrying the same
 * provider cannot help, so it stays fatal. Callers pass
 * lastFailureWasStreamError=false for it (it is only true when a real
 * stream/provider error was caught in this attempt).
 */
export function shouldRetryStreamFailure(input: {
  transientFailure: boolean;
  lastFailureWasStreamError: boolean;
  lastFailKind: "auth" | "request" | "capacity" | "dead" | "other";
}): boolean {
  if (input.transientFailure) return true;
  return input.lastFailureWasStreamError && input.lastFailKind === "other";
}

/**
 * A fatal stream error (auth / dead model / bad request — the provider
 * cannot serve) that lands while the build has files on disk must not
 * end a build the model was actively working on: the failure is the
 * provider's, not the build's. The drain converts it into a bounded
 * retry — the retry re-selects providers, so a dead provider does not
 * doom the turn, and the existing transient-retry budget still bounds
 * it.
 *
 * The gate is deliberately narrow on files, deliberately broad on the
 * verdict: files must be on disk, and the last check verdict must NOT
 * be a pass (checksOk !== true — a real failure OR no verdict at all).
 * A run that wrote nothing still settles failed as before
 * (Spider-Verse protection), and — critically — this only ever buys
 * another ROUND, never a finish: the finish rules
 * (isEvidenceCompleteRun / isCompleteBuildRun / canFinish via
 * needsBuildCheck) all still require a real passing check
 * (checksOk === true) to complete, so a run that never verifies can
 * be retried but can never complete. Retry and finish stay distinct.
 * (2026-12-06 Max live test: the run wrote index.html, styles.css
 * and script.js, then died on a provider error before any check ran
 * — checksOk null, not false — so the old `=== false` gate never
 * fired and the run settled failed with the build sitting on disk.)
 */
export function shouldRetryFatalMidRepair(input: {
  hasFiles: boolean;
  checksOk: boolean | null | undefined;
}): boolean {
  return input.hasFiles && input.checksOk !== true;
}

/**
 * A stream error recorded by the UI-stream onError counts as this
 * attempt's failure only when the stream itself died. The onError
 * callback fires for tool errors too (the SDK converts a thrown tool
 * `execute` into a tool-output-error part through the same callback),
 * but the stream CONTINUES after a tool error — the model sees the
 * error as a tool result, recovers, and keeps working. Applying a
 * tool error as the attempt's stream error poisons the whole attempt:
 * the success check (`if (!streamErrorMessage)`) fails, the provider
 * is demoted for a failure that was not its fault, and the signalling
 * block writes a retry/error part instead of the clean summary even
 * though the model recovered and finished the work (2026-12-06 Max
 * live test: a mid-run write failure set streamErrorMessage, then
 * styles.css and script.js were written anyway — yet the attempt
 * counted as failed).
 *
 * The discriminator is the finish part: when the stream itself dies
 * the SDK enqueues an "error" part and closes the stream with NO
 * finish part; when the stream completes — even after tool errors —
 * a finish part arrives. So a pending error applies only when no
 * finish part arrived. Our own 600s abort also yields no finish part,
 * but it has its own evidence-summary path (no retry/error signal),
 * so it never applies here either.
 */
export function shouldApplyPendingStreamError(input: {
  /** The onError callback recorded an error this attempt (tool or stream). */
  hasPendingError: boolean;
  /** A finish part arrived — the stream completed. */
  streamFinished: boolean;
  /** Our own 600s abort fired — handled by the abort path, not this one. */
  streamAborted: boolean;
}): boolean {
  if (!input.hasPendingError) return false;
  if (input.streamAborted) return false;
  return !input.streamFinished;
}

/**
 * The continuation instruction for a round that ended with ZERO files
 * written. The old inline nudge assumed build_website had failed ("If
 * build_website failed, do not call it again... write the site yourself
 * with write_file") — but it fired on ANY empty round, including rounds
 * the model spent entirely on research/reads without ever calling
 * build_website. That steered the model OFF the one tool that writes
 * every file and persists each one the moment it is generated (so a cut
 * mid-build keeps the finished files) and ONTO write_file, one file at a
 * time, all-or-nothing per file: a stream cut mid-generation loses the
 * whole file, so only the smallest file (the index.html shell) ever
 * survived (2026-12-05 Max live test: one bare shell, no styles.css, no
 * script.js). Lead with build_website; write_file stays the fallback for
 * when build_website already failed in this run — the model knows that
 * from the tool error it saw, which tells it not to call build_website
 * again.
 */
export function emptyBuildContinueInstruction(): string {
  return `IMPORTANT: the last round ended with ZERO files written — the project is still empty. Build the site NOW with build_website: it writes every file and saves each one to the project the moment it is generated, so a cut mid-build keeps the finished files instead of losing everything. Only if build_website already failed in this run (you saw its error telling you not to call it again), write the site yourself with write_file, one file per call (site.json first, then index.html, then css/styles.css, js/data.js and js/app.js, then the pages under pages/). Do not mark your tasks done until the files exist.`;
}
