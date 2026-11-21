// Analyze a bounded export already stored in the authorized project's files.
export function businessReport(
  files: readonly { path: string; content: string }[],
  input: { path: string; groupBy: string; idField: string },
) {
  const file = files.find((entry) => entry.path === input.path);
  if (!file || !/\.json$/i.test(file.path))
    return { error: "Choose an existing project JSON file." };
  if (file.content.length > 500_000) return { error: "Export exceeds 500,000 characters." };
  let records: unknown;
  try {
    records = JSON.parse(file.content);
  } catch {
    return { error: "The export contains invalid JSON." };
  }
  if (!Array.isArray(records) || records.length > 10_000)
    return { error: "Expected an array of up to 10,000 records." };

  const groups = new Map<string | number, number>();
  const ids = new Set<string | number>();
  let missingGroup = 0;
  let missingId = 0;
  let repeatedIds = 0;
  const field = (row: Record<string, unknown>, key: string) => {
    const value = Object.hasOwn(row, key) ? row[key] : undefined;
    if (typeof value === "string") return value.trim() || undefined;
    if (typeof value === "number" && Number.isSafeInteger(value)) return value;
  };
  for (const row of records) {
    if (!row || typeof row !== "object" || Array.isArray(row))
      return { error: "Every export row must be a JSON object." };
    const group = field(row, input.groupBy);
    if (group === undefined) missingGroup++;
    else groups.set(group, (groups.get(group) ?? 0) + 1);
    const id = field(row, input.idField);
    if (id === undefined) missingId++;
    else if (ids.has(id)) repeatedIds++;
    else ids.add(id);
  }
  const top = [...groups].sort((a, b) => b[1] - a[1]).slice(0, 20);
  return {
    path: file.path,
    records: records.length,
    groupBy: input.groupBy,
    idField: input.idField,
    missingGroup,
    missingId,
    repeatedIds,
    groups: top.map(([label, count]) => ({
      label: String(label).slice(0, 120),
      labelType: typeof label,
      count,
    })),
    omittedGroups: groups.size - top.length,
    summary: `Analyzed ${records.length} records across ${groups.size} groups. Found ${repeatedIds} repeated ID occurrences.`,
  };
}
