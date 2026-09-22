import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * A12 — real checkpoints. Each row stores the real preview HTML and the real
 * list of files written at that moment, so "Rollback here" genuinely restores
 * the project rather than only re-labelling the UI.
 */

export type CheckpointRow = {
  id: string;
  summary: string;
  screenshot_url: string | null;
  files_changed: { path: string; bytes: number }[];
  created_at: string;
};

export const listCheckpoints = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<CheckpointRow[]> => {
    const { data: rows } = await context.supabase
      .from("project_checkpoints")
      .select("id, summary, screenshot_url, files_changed, created_at")
      .eq("project_id", data.projectId)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(50);
    return (rows ?? []).map((r) => ({
      id: r.id,
      summary: r.summary,
      screenshot_url: r.screenshot_url,
      files_changed: (r.files_changed as { path: string; bytes: number }[] | null) ?? [],
      created_at: r.created_at,
    }));
  });

/** Restores the real preview HTML captured at that checkpoint. */
export const rollbackToCheckpoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ projectId: z.string().uuid(), checkpointId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: cp } = await context.supabase
      .from("project_checkpoints")
      .select("html_snapshot, summary")
      .eq("id", data.checkpointId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!cp?.html_snapshot) {
      return { ok: false as const, error: "That checkpoint has no saved site state to restore." };
    }
    const { error } = await context.supabase
      .from("projects")
      .update({ preview_html: cp.html_snapshot })
      .eq("id", data.projectId)
      .eq("user_id", context.userId);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const, html: cp.html_snapshot, summary: cp.summary };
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
