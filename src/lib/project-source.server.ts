import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type SourceFile = { path: string; content: string };
type StoredParts = {
  project_file?: Partial<SourceFile> & { file_set_id?: string };
  code?: SourceFile[];
};

// Both callers authorize the project before reading. Never fall back to an
// assembled HTML snapshot after a failed or truncated source query.
export async function projectSource(
  db: SupabaseClient<Database>,
  projectId: string,
): Promise<SourceFile[]> {
  const files = () =>
    db
      .from("messages")
      .select("parts")
      .eq("project_id", projectId)
      .eq("role", "file")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
  const { data: latest, error } = await files()
    .not("parts->project_file->>file_set_id", "is", null)
    .limit(1);
  if (error) throw new Error("Could not read the latest project revision. Retry before editing.");
  const id: string | undefined = (latest?.[0]?.parts as StoredParts | null)?.project_file
    ?.file_set_id;
  if (id) {
    const result = new Map<string, SourceFile>();
    for (let offset = 0; ; offset += 200) {
      const page: { data: Array<{ parts: unknown }> | null; error: unknown } = await files()
        .eq("parts->project_file->>file_set_id", id)
        .range(offset, offset + 199);
      if (page.error || !page.data)
        throw new Error("Could not load the complete file set. Retry before editing.");
      for (const row of page.data) {
        const file: StoredParts["project_file"] = (row.parts as StoredParts)?.project_file;
        if (!file?.path || typeof file.content !== "string" || file.file_set_id !== id)
          throw new Error("Invalid source record. Check the project checkpoint.");
        if (!result.has(file.path))
          result.set(file.path, { path: file.path, content: file.content });
      }
      if (page.data.length < 200) break;
    }
    if (!result.size) throw new Error("Revision unavailable. Reload the project before editing.");
    return [...result.values()];
  }
  const legacy = await db
    .from("messages")
    .select("parts")
    .eq("project_id", projectId)
    .eq("role", "assistant")
    .not("parts->code", "is", null)
    .order("created_at", { ascending: false })
    .limit(200);
  if (legacy.error) throw new Error("Could not load legacy project files.");
  for (const row of legacy.data ?? []) {
    const code = (row.parts as StoredParts)?.code;
    if (Array.isArray(code) && code.length) return code;
  }
  return [];
}
