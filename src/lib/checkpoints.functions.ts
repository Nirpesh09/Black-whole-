import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  isCheckpointContextSnapshot,
  restoreCheckpointContext,
  summarizeCheckpointContext,
} from "@/lib/checkpoint-context.server";

/**
 * A12 — real checkpoints. Each row stores the real preview HTML and the real
 * list of files written at that moment, so "Rollback here" genuinely restores
 * the project rather than only re-labelling the UI.
 *
 * Checkpoints v2 — rows may also carry a `context_snapshot` (conversation +
 * agent-memory state at checkpoint time, see checkpoint-context.server.ts).
 * Restoring such a checkpoint restores files/preview AND conversation AND
 * memory. Rows without a snapshot keep the original files-only behaviour.
 * All context_snapshot reads are best-effort: before the migration that adds
 * the column is applied, everything behaves exactly as the original version.
 */

export type CheckpointRow = {
  id: string;
  summary: string;
  screenshot_url: string | null;
  files_changed: { path: string; bytes: number }[];
  created_at: string;
  /** Checkpoints v2 — conversation/memory captured with this checkpoint. */
  has_context: boolean;
  message_count: number;
  memory_count: number;
  /** The run prompt this checkpoint belongs to (excerpt), when known. */
  prompt_excerpt: string | null;
};

export const listCheckpoints = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<CheckpointRow[]> => {
    const baseSelect = "id, summary, screenshot_url, files_changed, created_at";
    let rows: any[] | null = null;
    const withContext = await context.supabase
      .from("project_checkpoints")
      .select(`${baseSelect}, context_snapshot`)
      .eq("project_id", data.projectId)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (!withContext.error) {
      rows = withContext.data;
    } else {
      // context_snapshot column not there yet (migration pending) — old shape.
      const fallback = await context.supabase
        .from("project_checkpoints")
        .select(baseSelect)
        .eq("project_id", data.projectId)
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(50);
      rows = fallback.data;
    }

    const mapped: CheckpointRow[] = (rows ?? []).map((r) => {
      const ctx = summarizeCheckpointContext(r.context_snapshot);
      return {
        id: r.id,
        summary: r.summary,
        screenshot_url: r.screenshot_url,
        files_changed: (r.files_changed as { path: string; bytes: number }[] | null) ?? [],
        created_at: r.created_at,
        has_context: ctx.has_context,
        message_count: ctx.message_count,
        memory_count: ctx.memory_count,
        prompt_excerpt: ctx.prompt_excerpt,
      };
    });

    // Pair checkpoints that have no stored prompt with the user message that
    // created them: the nearest user prompt at or before the checkpoint time.
    if (mapped.some((r) => !r.prompt_excerpt)) {
      const { data: prompts } = await context.supabase
        .from("messages")
        .select("content, created_at")
        .eq("project_id", data.projectId)
        .eq("user_id", context.userId)
        .eq("role", "user")
        .not("content", "is", null)
        .order("created_at", { ascending: false })
        .limit(200);
      for (const row of mapped) {
        if (row.prompt_excerpt) continue;
        const nearest = (prompts ?? []).find(
          (p) => new Date(p.created_at).getTime() <= new Date(row.created_at).getTime(),
        );
        if (nearest?.content) row.prompt_excerpt = nearest.content.slice(0, 140);
      }
    }

    return mapped;
  });

/** Restores the real preview HTML captured at that checkpoint, plus — for
 * checkpoints v2 rows — the conversation and agent memory captured with it. */
export const rollbackToCheckpoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ projectId: z.string().uuid(), checkpointId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    let cp: any = null;
    const withContext = await context.supabase
      .from("project_checkpoints")
      .select("html_snapshot, summary, created_at, context_snapshot")
      .eq("id", data.checkpointId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!withContext.error) {
      cp = withContext.data;
    } else {
      const fallback = await context.supabase
        .from("project_checkpoints")
        .select("html_snapshot, summary, created_at")
        .eq("id", data.checkpointId)
        .eq("user_id", context.userId)
        .maybeSingle();
      cp = fallback.data;
    }
    if (!cp?.html_snapshot) {
      return { ok: false as const, error: "That checkpoint has no saved site state to restore." };
    }
    const { error } = await context.supabase
      .from("projects")
      .update({ preview_html: cp.html_snapshot })
      .eq("id", data.projectId)
      .eq("user_id", context.userId);
    if (error) return { ok: false as const, error: error.message };

    // Checkpoints v2: also roll the conversation + agent memory back to the
    // state captured with this checkpoint. Old checkpoints have no snapshot
    // and restore the preview only, exactly as before.
    let restored: { messages: number; memories: number } | null = null;
    if (isCheckpointContextSnapshot(cp.context_snapshot)) {
      restored = await restoreCheckpointContext(context.supabase as never, {
        projectId: data.projectId,
        userId: context.userId,
        checkpointCreatedAt: cp.created_at,
        snapshot: cp.context_snapshot,
      });
    }
    return {
      ok: true as const,
      html: cp.html_snapshot,
      summary: cp.summary,
      has_context: restored !== null,
      restored_messages: restored?.messages ?? 0,
      restored_memories: restored?.memories ?? 0,
    };
  });

/** D1 — records one real, non-sensitive behaviour event. */
export const trackBehavior = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        eventType: z.string().max(60),
        eventTarget: z.string().max(200).nullish(),
        projectId: z.string().uuid().nullish(),
        metadata: z.record(z.string(), z.unknown()).nullish(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await context.supabase.from("user_behavior_events").insert({
      user_id: context.userId,
      event_type: data.eventType,
      event_target: data.eventTarget ?? null,
      project_id: data.projectId ?? null,
      metadata: (data.metadata ?? {}) as never,
    });
    return { ok: true as const };
  });
