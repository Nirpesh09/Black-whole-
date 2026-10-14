import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type CheckpointFile = { path: string; content: string };

const fileSchema = z.object({
  path: z.string().min(1).max(200),
  content: z.string().max(500000),
});

/**
 * Create a checkpoint (snapshot) of the project's current files.
 * Called automatically before major agent runs, or manually from the History panel.
 */
export const createCheckpoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; summary: string; files: CheckpointFile[] }) =>
    z
      .object({
        projectId: z.string().uuid(),
        summary: z.string().min(1).max(120),
        files: z.array(fileSchema).max(200),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Verify the project belongs to the user (via projects table if it exists)
    // We store the checkpoint regardless; RLS ensures user isolation.

    const { data: row, error } = await supabase
      .from("project_checkpoints")
      .insert({
        user_id: userId,
        project_id: data.projectId,
        summary: data.summary,
        files_changed: data.files as any,
        
      })
      .select("id, summary, created_at, files_changed")
      .single();
    if (error) throw new Error(error.message);

    // Keep only the 20 most recent checkpoints per project (prune old ones)
    const { data: all } = await supabase
      .from("project_checkpoints")
      .select("id")
      .eq("user_id", userId)
      .eq("project_id", data.projectId)
      .order("created_at", { ascending: false });
    if (all && all.length > 20) {
      const toDelete = all.slice(20).map((r) => r.id);
      await supabase.from("project_checkpoints").delete().in("id", toDelete);
    }

    return row;
  });

/**
 * List checkpoints for a project, newest first.
 */
export const listCheckpoints = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) =>
    z.object({ projectId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows, error } = await supabase
      .from("project_checkpoints")
      .select("id, summary, created_at, files_changed")
      .eq("user_id", userId)
      .eq("project_id", data.projectId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/**
 * Get the full file snapshot for a checkpoint (for restore).
 */
export const getCheckpoint = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { checkpointId: string }) =>
    z.object({ checkpointId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("project_checkpoints")
      .select("id, project_id, summary, files_changed, created_at")
      .eq("user_id", userId)
      .eq("id", data.checkpointId)
      .single();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Checkpoint not found");
    return { ...row, files: row.files_changed as any } as {
      id: string;
      project_id: string;
      summary: string;
      files: CheckpointFile[];
      created_at: string;
    };
  });

/**
 * Delete a checkpoint.
 */
export const deleteCheckpoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { checkpointId: string }) =>
    z.object({ checkpointId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("project_checkpoints")
      .delete()
      .eq("user_id", userId)
      .eq("id", data.checkpointId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
