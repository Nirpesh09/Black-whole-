import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type FilePart = { project_file?: { file_set_id?: string; path?: string; content?: string } };

// The caller has already checked ownership. Pin the read to the newest file
// set before paging. Assistant messages and older sets cannot displace files.
export async function loadStudioFiles(db: SupabaseClient<Database>, projectId: string) {
  const { data: head, error } = await db
    .from("messages")
    .select("parts, created_at")
    .eq("project_id", projectId)
    .eq("role", "file")
    .not("parts->project_file->>file_set_id", "is", null)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Could not read the project's current file set.");
  if (!head) return null;
  const setId = (head.parts as FilePart | null)?.project_file?.file_set_id;
  if (!setId) throw new Error("The project's current file set has no identifier.");

  const files = new Map<string, string>();
  for (let offset = 0; ;) {
    const { data: page, error: readError } = await db
      .from("messages")
      .select("parts")
      .eq("project_id", projectId)
      .eq("role", "file")
      .eq("parts->project_file->>file_set_id", setId)
      .lte("created_at", head.created_at)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + 99);
    if (readError) throw new Error("Could not load all project files. Retry before editing.");
    if (!page?.length) break;
    for (const row of page) {
      const file = (row.parts as FilePart | null)?.project_file;
      if (!file?.path || typeof file.content !== "string")
        throw new Error("A stored file could not be read. Review the file set before editing.");
      if (!files.has(file.path)) files.set(file.path, file.content);
    }
    offset += page.length;
  }
  if (!files.size)
    throw new Error("The current file set disappeared while loading. Retry before editing.");
  return Array.from(files, ([path, content]) => ({ path, content }));
}
