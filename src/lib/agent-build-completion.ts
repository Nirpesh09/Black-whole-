/** A finished report can describe blocked work without claiming a passing build. */
export function isTerminalBuildReport(
  tasks: ReadonlyArray<{ status: string }>,
  checksOk: unknown,
): boolean {
  if (tasks.some((task) => task.status === "pending" || task.status === "running")) {
    return false;
  }
  return tasks.some((task) => task.status === "failed") || checksOk === false;
}

/**
 * The work is really done — every planned task closed, the last
 * verification passed, and files exist in the project. The drain's
 * normal finish (canFinish) needs a clean summary in the CURRENT round,
 * so a round that ends on a transient provider failure AFTER the build
 * is done can never finish: it has no summary, so the drain retries it,
 * the model researches again, that round dies the same way, and the run
 * loops until a budget gives out (2026-12-05 Max live test: tasks 7/7
 * done, checks passed, preview rendering — yet 25 more Researching
 * rounds and no finish message at 15 minutes). This is the escape: when
 * the last known state already proves the build complete, a failed
 * round finishes the run instead of retrying it.
 *
 * Corroboration matters: the task list is model-reported, so tasks
 * alone never finish a run — the server-computed checks verdict and
 * the server-computed file list must agree. checksOk must be a real
 * `true` (null means no check ever ran); projectFiles must be the
 * latest summary's file list, non-empty.
 */
export function isCompleteBuildRun(input: {
  tasks: ReadonlyArray<{ status: string }>;
  checksOk: unknown;
  projectFiles: unknown;
}): boolean {
  const tasks = input.tasks ?? [];
  if (tasks.length === 0) return false;
  if (!tasks.every((t) => t.status === "done" || t.status === "skipped")) return false;
  if (input.checksOk !== true) return false;
  return Array.isArray(input.projectFiles) && input.projectFiles.length > 0;
}

/**
 * The build is provably done from server-computed evidence alone — no
 * model-reported task list required. This is the finish the
 * model-reported rules cannot reach: the model creates its plan with
 * update_tasks (5 tasks, all pending) and then does the whole build in
 * one build_website call, so it posts "Done" prose without ever calling
 * update_tasks again — prevTasks stays 0/5 forever, canFinish() stays
 * false forever, the drain nudges, the model answers prose with no tool
 * calls, and the run dies on "no healthy provider" (2026-12-05 Max
 * live test: tasks 0/5 from start to end, agent posted "Done. Here's
 * what was built and verified.", checks passed, 4 files on disk — yet
 * the run looped into round 2 and failed).
 *
 * The evidence is all server-side, never model-reported: checksOk must
 * be a real `true` (the final audit re-runs the checks on High/Max, so
 * a clean round carries a real verdict — null means no check ever ran);
 * projectFiles must be the latest summary's file list, non-empty; and
 * filesChanged must be non-empty, so a run that wrote nothing can never
 * finish this way (the Spider-Verse protection: an empty project still
 * fails honestly). A task the model marked "failed" blocks the finish —
 * a failed task means something went wrong, and finishing over it would
 * hide the failure. An empty task list does not block it: a run whose
 * model never created a plan is still done when the files and the
 * checks prove it.
 */
export function isEvidenceCompleteRun(input: {
  checksOk: unknown;
  projectFiles: unknown;
  filesChanged: unknown;
  tasks?: ReadonlyArray<{ status: string; title?: string }>;
}): boolean {
  if (input.checksOk !== true) return false;
  if (!Array.isArray(input.projectFiles) || input.projectFiles.length === 0) return false;
  if (!Array.isArray(input.filesChanged) || input.filesChanged.length === 0) return false;
  const tasks = input.tasks ?? [];
  if (tasks.some((t) => t.status === "failed")) return false;
  return true;
}

/**
 * The loop-level finish the clean-end checks already use, as one rule:
 * the agent closed every task it set itself, or the work is on disk
 * after at least one nudge round. (2026-12-06 Max live test: the final
 * message failed AFTER tasks 5/5 done and files written — the
 * transient-error path never reached these checks, so the drain burned
 * its retries and settled failed instead of finishing. The same rule now
 * runs on the error path and at settle, so a failure after the work is
 * done finishes the run instead of retrying it.) Mirrors the two
 * clean-end blocks in the drain (tasks-closed, work-on-disk-after-nudge)
 * so all three sites agree on what "done" means.
 */
export function isLoopFinishedRun(input: {
  tasks: ReadonlyArray<{ status: string }>;
  filesTouched: number;
  continuationRounds: number;
}): boolean {
  if (input.filesTouched <= 0) return false;
  const tasks = input.tasks ?? [];
  const tasksClosed =
    tasks.length > 0 && tasks.every((t) => t.status === "done" || t.status === "skipped");
  if (tasksClosed) return true;
  return input.continuationRounds >= 1;
}

/**
 * A data-summary's checks verdict, merged with the previous round's: a
 * round that did not run a check reports null, which is "no new
 * information" — it must not erase a real verdict an earlier round
 * recorded, or a later files-only round clobbers the verified evidence
 * the finish rules need (the drain replaces lastSummary wholesale on
 * every data-summary, and a verify-only round's successor can carry
 * checksOk null). A real verdict (true/false) always wins: a fresh
 * failure must override an earlier pass, and a fresh pass must override
 * an earlier failure.
 */
export function mergeSummaryChecksOk(prev: unknown, next: unknown): boolean | null {
  if (typeof next === "boolean") return next;
  if (prev === true) return true;
  if (prev === false) return false;
  return null;
}

/**
 * The filesChanged evidence for isEvidenceCompleteRun: the latest
 * summary's list when it has entries, else the files the run actually
 * touched (accumulated across rounds). A round that only verified the
 * build writes no files, so its summary carries filesChanged=[] even
 * though the run wrote files in earlier rounds — without the fallback
 * the evidence finish can never fire for a verify-only round.
 */
export function evidenceFilesChanged(
  summaryFilesChanged: unknown,
  filesTouched: ReadonlySet<string> | ReadonlyArray<string>,
): Array<{ path: string }> {
  if (Array.isArray(summaryFilesChanged) && summaryFilesChanged.length > 0) {
    return summaryFilesChanged as Array<{ path: string }>;
  }
  const touched = Array.isArray(filesTouched) ? filesTouched : [...filesTouched];
  return touched
    .filter((p): p is string => typeof p === "string" && p.length > 0)
    .map((path) => ({ path }));
}