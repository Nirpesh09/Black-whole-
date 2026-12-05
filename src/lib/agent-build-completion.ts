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