export type SavedFile = { path: string; content: string };
function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
/** Rows must be newest-first. Only the active file set is eligible to ship. */
export function savedSiteFiles(rows: ReadonlyArray<{ parts: unknown }>): SavedFile[] {
  const records = rows.map(row => record(row.parts));
  const active = records.map(p => record(p?.["project_file"]))
    .find(p => typeof p?.["file_set_id"] === "string")?.["file_set_id"];
  const files = new Map<string, SavedFile>();
  if (active) {
    for (const parts of records) {
      const f = record(parts?.["project_file"]);
      if (f?.["file_set_id"] !== active) continue;
      const path = f["path"], content = f["content"];
      if (typeof path === "string" && path && typeof content === "string" && !files.has(path)) files.set(path,{path,content});
    }
    return [...files.values()];
  }
  for (const parts of records) {
    const code = parts?.["code"];
    if (!Array.isArray(code)) continue;
    const valid = code.flatMap(value => {
      const f = record(value);
      return typeof f?.["path"] === "string" && typeof f["content"] === "string" ? [{path:f["path"],content:f["content"]}] : [];
    });
    if (valid.length) return valid;
  }
  return [];
}
