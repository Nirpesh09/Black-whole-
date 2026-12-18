// Whitelist just the names of project files. A tool payload can also contain
// full source, replacement text and credentials, none of which belong in a title.
export function projectPaths(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const record = value as Record<string, unknown>;
  const files = record.diffs ?? record.edits ?? record.files;
  const candidates =
    typeof record.path === "string" ? [record.path] : Array.isArray(files) ? files : [];
  const paths = new Set<string>();
  for (const item of candidates) {
    const path = typeof item === "string" ? item : item?.path;
    if (typeof path !== "string" || path.length > 180 || !/^[\p{L}\p{N}._/@()+[\] -]+$/u.test(path))
      continue;
    if (
      path.startsWith("/") ||
      path.split("/").some((part) => !part || part === "..") ||
      /^(?:sk-|ghp_|eyJ)/.test(path)
    )
      continue;
    paths.add(path);
  }
  return [...paths];
}

export function fileAction(tool: string, value: unknown, done: boolean) {
  if (!["read_file", "write_file", "apply_patch", "build_website"].includes(tool)) return;
  const data = (value ?? {}) as Record<string, unknown>;
  if (done && (data.error || data.ok === false || data.applied === false || data.written === false))
    return;
  // A build's files array can include unchanged files. Only report its diff.
  if (tool === "build_website" && !Array.isArray(data.diffs)) return;
  const paths = projectPaths(value);
  if (!paths.length) return;
  const verb =
    tool === "read_file"
      ? done
        ? "Read"
        : "Reading"
      : tool === "write_file"
        ? done
          ? data.created
            ? "Created"
            : "Wrote"
          : "Writing"
        : done
          ? "Changed"
          : "Editing";
  const names = paths.slice(0, 4).join(", ") + (paths.length > 4 ? " …" : "");
  return verb + " " + (paths.length === 1 ? names : paths.length + " files — " + names);
}
