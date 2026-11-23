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