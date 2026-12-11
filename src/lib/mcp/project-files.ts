// Project file access for the MCP server, as the signed-in user.
//
// Files live in the `messages` table as rows with role="file" and a
// parts.project_file payload {file_set_id, path, content} — the same shape the
// build agent and the GitHub importer write. Reads take the newest row per
// path inside the newest file set; writes append a new row, so history is kept
// and the newest wins. Ownership is checked explicitly in every entry point
// (assertProjectAccess) with RLS as the backstop — never RLS alone.
import { createClient } from "@supabase/supabase-js";
import { configuredSupabasePair } from "@/lib/supabase-endpoint.server";
import type { ToolContext } from "@lovable.dev/mcp-js";
import type { Database } from "@/integrations/supabase/types";

type Part = { project_file?: { file_set_id?: string; path?: string; content?: string } };

export function supabaseForUser(ctx: ToolContext) {
  const { url, key } = configuredSupabasePair();
  return createClient<Database>(
    url,
    key,
    {
      global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
}

export type ProjectFile = { path: string; content: string };

/**
 * Explicit owner-or-accepted-collaborator check (audit 3.1): the old
 * tools selected by id alone and relied on RLS only. RLS is the
 * backstop, not the only check. `editor` restricts to owner or
 * editor/admin collaborators (mutations); reads allow viewer
 * collaborators too.
 */
export async function assertProjectAccess(
  ctx: ToolContext,
  projectId: string,
  editor: boolean,
): Promise<void> {
  const userId = ctx.getUserId();
  if (!userId) throw new Error("Not authenticated");
  const supabase = supabaseForUser(ctx);
  const { data: owned } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  if (owned) return;
  const { data: shared } = await supabase
    .from("project_collaborators")
    .select("role")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .eq("status", "accepted")
    .maybeSingle();
  const role = (shared as { role?: string } | null)?.role;
  if (!role) throw new Error("Project not found");
  if (editor && role !== "editor" && role !== "admin") {
    throw new Error("Project not found");
  }
}

/** Newest file rows for a project, newest first. */
async function loadRows(ctx: ToolContext, projectId: string) {
  const { data, error } = await supabaseForUser(ctx)
    .from("messages")
    .select("parts, role, created_at")
    .eq("project_id", projectId)
    .in("role", ["file", "assistant"])
    .order("created_at", { ascending: false })
    .limit(400);
  if (error) throw new Error(error.message);
  return (data ?? []) as Array<{ parts: Part | null }>;
}

/** The current working file set: newest set id plus newest content per path. */
export async function loadFiles(
  ctx: ToolContext,
  projectId: string,
): Promise<{ fileSetId: string | null; files: ProjectFile[] }> {
  // Explicit access check (audit 3.1): the old code relied on RLS alone
  // ("RLS does the ownership check" header comment). A missing or
  // misapplied messages policy would have let one user read or plant
  // file rows in another user's project.
  await assertProjectAccess(ctx, projectId, false);
  const rows = await loadRows(ctx, projectId);
  const withFiles = rows
    .map((r) => r.parts?.project_file)
    .filter((p): p is NonNullable<Part["project_file"]> => !!p?.path);
  if (!withFiles.length) return { fileSetId: null, files: [] };

  const fileSetId = withFiles[0].file_set_id ?? null;
  const inSet = fileSetId ? withFiles.filter((p) => p.file_set_id === fileSetId) : withFiles;

  const seen = new Set<string>();
  const files: ProjectFile[] = [];
  for (const p of inSet) {
    const path = p.path as string;
    if (seen.has(path)) continue;
    seen.add(path);
    files.push({ path, content: typeof p.content === "string" ? p.content : "" });
  }
  return { fileSetId, files };
}

/**
 * Write files into the project's current set (a fresh set if it has none).
 * Returns the set id used. Overwriting a path appends a newer row for the same
 * path, which is exactly how the build agent records an edit.
 */
export async function writeFiles(
  ctx: ToolContext,
  projectId: string,
  writes: ProjectFile[],
): Promise<{ fileSetId: string; written: number }> {
  if (!writes.length) throw new Error("No files given");
  // Owner or editor-collaborator only — before any read or write.
  await assertProjectAccess(ctx, projectId, true);
  const { fileSetId: existing } = await loadFiles(ctx, projectId);
  const fileSetId = existing ?? crypto.randomUUID();

  const { data: auth } = await supabaseForUser(ctx).auth.getUser();
  const userId = auth?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const rows = writes.map((f) => ({
    project_id: projectId,
    user_id: userId,
    role: "file" as const,
    content: null,
    parts: { project_file: { file_set_id: fileSetId, path: f.path, content: f.content } },
  }));
  const { error } = await supabaseForUser(ctx).from("messages").insert(rows);
  if (error) throw new Error(error.message);

  // Keep the preview in step with index.html so the site is viewable straight
  // away, the same field the preview route reads.
  const index =
    writes.find((f) => f.path === "index.html") ??
    writes.find((f) => f.path.endsWith("/index.html"));
  if (index) {
    await supabaseForUser(ctx)
      .from("projects")
      .update({ preview_html: index.content, status: "built" })
      .eq("id", projectId);
  }
  return { fileSetId, written: writes.length };
}

/** Delete one path by appending an empty tombstone row is avoided: we drop all
 *  rows for that path in the current set instead, which is symmetric with how
 *  the file was added. */
export async function deleteFile(
  ctx: ToolContext,
  projectId: string,
  path: string,
): Promise<{ deleted: number }> {
  // Owner or editor-collaborator only — before any read or delete.
  await assertProjectAccess(ctx, projectId, true);
  const { data, error } = await supabaseForUser(ctx)
    .from("messages")
    .select("id, parts")
    .eq("project_id", projectId)
    .eq("role", "file")
    .limit(400);
  if (error) throw new Error(error.message);
  const ids = (data ?? [])
    .filter((r) => {
      const part = (r.parts as Part | null)?.project_file;
      return part?.path === path;
    })
    .map((r) => r.id);
  if (!ids.length) return { deleted: 0 };
  const { error: delErr } = await supabaseForUser(ctx).from("messages").delete().in("id", ids);
  if (delErr) throw new Error(delErr.message);
  return { deleted: ids.length };
}

export function previewUrl(projectId: string): string {
  const base = process.env.PUBLIC_APP_URL || "https://blackwhole.online";
  return `${base}/api/preview/${projectId}`;
}
