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
 *   rate-limited, dropped stream) also resets it to 0: the agent never
 *   got the chance to act, so it is a FAILED round, not a silent one, and
 *   must not consume the no-progress budget. (2026-12-04 Spider-Verse:
 *   capacity rounds counted as "This round ran no commands and changed
 *   no files (1/2)" even though the provider never answered — the run
 *   was blamed for stalling when it was the providers that were dry.)
 * - A genuinely silent round (no actions, files, or commands, and no
 *   failure) increments it.
 */
export function nextNoProgressRounds(input: {
  actions: number;
  files: number;
  commands: number;
  transientFailure: boolean;
  current: number;
}): number {
  if (input.transientFailure) return 0;
  if (roundMadeProgress(input)) return 0;
  return input.current + 1;
}

/**
 * Tools that do real work — write a file, run a check or a command, verify
 * a preview, build the site, generate an image. Reading is not work: a
 * round that only re-reads files the model already read (read_file,
 * list_files, web_search, fetch_url, ...) changed nothing and verified
 * nothing, so it must NOT count as progress.
 *
 * Why this exists (2026-12-05 Max live test): the drain counted EVERY tool
 * call as an action, so a round with 58 "Reading project files…" stages
 * counted as full progress and the two-round no-progress stop never fired
 * — the run looped on reads for 14 minutes with no writes and no finish.
 * Only work tools reset the silent-round counter now.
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
  "generate_image",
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
