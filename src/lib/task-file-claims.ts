/**
 * Cross-checking a task list against the files that actually exist.
 *
 * update_tasks takes the model's word for it ("Write script.js
 * interactions" marked done), and the only honesty guard fires when the
 * project has ZERO files — a task naming a file that was never written
 * passes silently (2026-12-06 Max live test: "Write script.js
 * interactions" done, no script.js anywhere in the project). These
 * helpers extract the filenames a task title claims and find the ones
 * missing from the project, so update_tasks can warn the model while
 * the run is still live instead of finishing over work that never
 * landed. Advisory only: a warning never blocks, and it never invents
 * a file — inlining the work in another file is legitimate, the model
 * just has to say so.
 */

/** File extensions a task title can plausibly claim to write. */
const CLAIMABLE_EXTENSIONS = new Set([
  "js", "jsx", "ts", "tsx", "mjs", "cjs",
  "css", "scss", "html", "htm",
  "json", "jsonld", "md", "txt", "xml", "csv",
  "svg", "png", "jpg", "jpeg", "webp", "gif", "ico",
  "py", "sql",
]);

/**
 * Filenames a task title claims to write, e.g. "Write script.js
 * interactions" → ["script.js"], "Add src/components/Hero.tsx" →
 * ["src/components/Hero.tsx"]. Only path-like tokens with a claimable
 * extension count — version numbers ("v2.0"), domains and prose do not.
 */
export function extractClaimedFiles(title: string): string[] {
  const tokens = String(title ?? "").match(/[A-Za-z0-9._\-/]+/g) ?? [];
  const claimed: string[] = [];
  for (const token of tokens) {
    const clean = token.replace(/^[./]+/, "").replace(/[.]+$/, "");
    if (!clean.includes(".")) continue;
    const ext = clean.split(".").pop()?.toLowerCase() ?? "";
    if (!CLAIMABLE_EXTENSIONS.has(ext)) continue;
    const base = clean.split("/").pop() ?? "";
    if (base.length <= ext.length + 1) continue;
    if (!claimed.includes(clean)) claimed.push(clean);
  }
  return claimed;
}

/**
 * Claimed files (from done tasks only) that do not exist in the project.
 * A claim matches when the project has the exact path or a path with the
 * same basename — "script.js" matches "script.js" and "src/script.js".
 * Returns one entry per missing file: { file, task }.
 */
export function missingClaimedFiles(
  tasks: ReadonlyArray<{ title: string; status: string }>,
  existingPaths: ReadonlyArray<string>,
): Array<{ file: string; task: string }> {
  const existing = new Set<string>();
  for (const p of existingPaths ?? []) {
    if (typeof p !== "string" || !p) continue;
    existing.add(p);
    const base = p.split("/").pop();
    if (base) existing.add(base);
  }
  const missing: Array<{ file: string; task: string }> = [];
  for (const task of tasks ?? []) {
    if (task.status !== "done") continue;
    for (const file of extractClaimedFiles(task.title)) {
      const base = file.split("/").pop() ?? file;
      if (existing.has(file) || existing.has(base)) continue;
      if (missing.some((m) => m.file === file)) continue;
      missing.push({ file, task: task.title });
    }
  }
  return missing;
}
