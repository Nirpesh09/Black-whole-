// Only force writes for actionable edit requests. A question, a review or a
// request to remember a preference must never become permission to mutate.
export function requestsEdit(text: string) {
  const prompt = text.trim();
  if (
    /^(?:please\s+)?(?:remember|forget|explain|review|plan|describe|summarize|what|why|how|where|when|is|does|can i|could i|should)\b/i.test(
      prompt,
    ) ||
    /\b(?:don['’]?t|do not|without|no)\s+(?:make |any )?(?:edits?|chang\w*|modify|implement|build|writ\w*)\b/i.test(
      prompt,
    )
  )
    return false;
  return /^(?:(?:hey|please|now|also|just|then|and|can you|could you|would you|i want (?:you to )?|i need (?:you to )?)\b[ ,]*)*(?:create|build|replace|fix|update|change|add|remove|delete|rename|edit|rewrite|redesign|modify|make|implement|wire|refactor|convert|move|style|rebuild|generate)\b/i.test(
    prompt,
  );
}

export function savedPaths(tool: string, output: unknown): string[] {
  if (!output || typeof output !== "object") return [];
  const result = output as Record<string, unknown>;
  if (result.error || result.ok === false) return [];
  if (
    tool === "write_file" &&
    result.written === true &&
    result.changed !== false &&
    typeof result.path === "string"
  )
    return [result.path];
  if (tool === "apply_patch" && result.applied !== true) return [];
  if (tool !== "apply_patch" && tool !== "build_website") return [];
  return changedPaths(result.diffs);
}
export function changedPaths(rows: unknown): string[] {
  return Array.isArray(rows)
    ? rows.flatMap((row) =>
        typeof row?.path === "string" && row.path && row.status !== "unchanged" ? [row.path] : [],
      )
    : [];
}
