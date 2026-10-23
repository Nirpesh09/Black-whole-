import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import {
  captureCheckpointContext,
  isCheckpointContextSnapshot,
  restoreCheckpointContext,
  summarizeCheckpointContext,
} from "@/lib/checkpoint-context.server";

export type CheckpointFile = { path: string; content: string };

const fileSchema = z.object({
  path: z.string().min(1).max(200),
  content: z.string().max(500000),
});

/**
 * Create a checkpoint (snapshot) of the project's current files.
 * Called automatically before major agent runs, or manually from the History panel.
 *
 * Checkpoints v2: the server also captures the conversation + agent memory at
 * this moment into `context_snapshot`, so a restore can roll all three back.
 * If the context_snapshot column is not there yet (migration pending), the
 * checkpoint is stored files-only, exactly as before.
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

    const snapshot = await captureCheckpointContext(supabase as never, {
      projectId: data.projectId,
      userId,
    });

    const baseRow = {
      user_id: userId,
      project_id: data.projectId,
      summary: data.summary,
      files_changed: data.files as any,
    };

    let row: any = null;
    let error: { message: string } | null = null;
    if (snapshot) {
      const attempt = await supabase
        .from("project_checkpoints")
        .insert({ ...baseRow, context_snapshot: snapshot as never })
        .select("id, summary, created_at, files_changed")
        .single();
      row = attempt.data;
      error = attempt.error;
    }
    if (!snapshot || error) {
      const fallback = await supabase
        .from("project_checkpoints")
        .insert(baseRow)
        .select("id, summary, created_at, files_changed")
        .single();
      row = fallback.data;
      error = fallback.error;
    }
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

    const ctx = summarizeCheckpointContext(snapshot);
    return {
      ...row,
      has_context: ctx.has_context,
      message_count: ctx.message_count,
      memory_count: ctx.memory_count,
      prompt_excerpt: ctx.prompt_excerpt,
    };
  });

/**
 * List checkpoints for a project, newest first.
 * Each row carries the checkpoints-v2 context counts (0 / has_context=false
 * for files-only checkpoints saved before v2).
 */
export const listCheckpoints = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) =>
    z.object({ projectId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const baseSelect = "id, summary, created_at, files_changed";
    let rows: any[] | null = null;
    let error: { message: string } | null = null;
    const withContext = await supabase
      .from("project_checkpoints")
      .select(`${baseSelect}, context_snapshot`)
      .eq("user_id", userId)
      .eq("project_id", data.projectId)
      .order("created_at", { ascending: false });
    if (!withContext.error) {
      rows = withContext.data;
    } else {
      const fallback = await supabase
        .from("project_checkpoints")
        .select(baseSelect)
        .eq("user_id", userId)
        .eq("project_id", data.projectId)
        .order("created_at", { ascending: false });
      rows = fallback.data;
      error = fallback.error;
    }
    if (error) throw new Error(error.message);
    return (rows ?? []).map((r) => {
      const ctx = summarizeCheckpointContext(r.context_snapshot);
      const { context_snapshot: _snapshot, ...rest } = r;
      return {
        ...rest,
        has_context: ctx.has_context,
        message_count: ctx.message_count,
        memory_count: ctx.memory_count,
        prompt_excerpt: ctx.prompt_excerpt,
      };
    });
  });

/**
 * Get the full file snapshot for a checkpoint (for restore), plus the
 * checkpoints-v2 context counts so the UI can say exactly what a restore
 * will roll back before the user confirms.
 */
export const getCheckpoint = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { checkpointId: string }) =>
    z.object({ checkpointId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const baseSelect = "id, project_id, summary, files_changed, created_at";
    let row: any = null;
    const withContext = await supabase
      .from("project_checkpoints")
      .select(`${baseSelect}, context_snapshot`)
      .eq("user_id", userId)
      .eq("id", data.checkpointId)
      .single();
    if (!withContext.error) {
      row = withContext.data;
    } else {
      const fallback = await supabase
        .from("project_checkpoints")
        .select(baseSelect)
        .eq("user_id", userId)
        .eq("id", data.checkpointId)
        .single();
      if (fallback.error) throw new Error(fallback.error.message);
      row = fallback.data;
    }
    if (!row) throw new Error("Checkpoint not found");
    const ctx = summarizeCheckpointContext(row.context_snapshot);
    const { context_snapshot: _snapshot, ...rest } = row;
    return { ...rest, files: row.files_changed as any, ...ctx } as {
      id: string;
      project_id: string;
      summary: string;
      files: CheckpointFile[];
      created_at: string;
      has_context: boolean;
      message_count: number;
      memory_count: number;
      prompt_excerpt: string | null;
    };
  });

/**
 * Checkpoints v2 — restore ONLY the conversation + agent memory captured
 * with a checkpoint. File restore keeps its existing path (the caller applies
 * the file snapshot); this is the context half of a full restore. Checkpoints
 * saved before v2 have no snapshot and report has_context=false.
 */
export const applyCheckpointContext = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { checkpointId: string }) =>
    z.object({ checkpointId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // context_snapshot is added by a pending migration; until the generated
    // types include it, read the row through an explicit shape.
    const { data: raw } = await supabase
      .from("project_checkpoints")
      .select("id, project_id, created_at, context_snapshot" as "*")
      .eq("user_id", userId)
      .eq("id", data.checkpointId)
      .maybeSingle();
    const row = raw as unknown as {
      id: string;
      project_id: string;
      created_at: string;
      context_snapshot: unknown;
    } | null;
    if (!row) throw new Error("Checkpoint not found");
    if (!isCheckpointContextSnapshot(row.context_snapshot)) {
      return { ok: true as const, has_context: false, messages: 0, memories: 0 };
    }
    const restored = await restoreCheckpointContext(supabase as never, {
      projectId: row.project_id,
      userId,
      checkpointCreatedAt: row.created_at,
      snapshot: row.context_snapshot,
    });
    return { ok: true as const, has_context: true, ...restored };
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
