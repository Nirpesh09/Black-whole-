import { runProjectChecks } from "./project-checks.server";

/**
 * A game can render entirely inside a canvas. Text and link audits do not
 * establish whether it works, so report only the static checks actually run.
 */
export function auditGamePreview(files: { path: string; content: string }[]) {
  const report = runProjectChecks(files);
  const hasEntry = files.some((file) => /(^|\/)index\.html$/i.test(file.path));
  const issues = report.issues.filter((issue) => issue.severity === "error");
  if (!hasEntry) {
    issues.unshift({
      path: "index.html",
      line: null,
      message: "Game entry file was not found.",
      severity: "error",
    });
  }
  const staticChecksPassed = hasEntry && report.ok;
  return {
    verified: false as const,
    kind: "static_game_audit" as const,
    staticChecksPassed,
    filesChecked: report.filesChecked,
    issues,
    summary: staticChecksPassed
      ? "Static game checks passed. Gameplay and rendering have not been tested in a browser."
      : "Static game checks found errors. Gameplay has not been tested in a browser.",
  };
}
