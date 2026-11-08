import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Thumbs up / thumbs down on one agent answer. Stored per user + project +
 * message so the rating survives a reload and can be changed later.
 */
export const rateAgentMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        projectId: z.string().uuid(),
        messageId: z.string().min(1).max(200),
        rating: z.union([z.literal(1), z.literal(-1)]),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("agent_feedback").upsert(
      {
        user_id: context.userId,
        project_id: data.projectId,
        message_id: data.messageId,
        rating: data.rating,
      },
      { onConflict: "user_id,project_id,message_id" },
    );
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

/**
 * The signed-in user's saved ratings for one project, keyed by message id,
 * so thumbs stay lit after a reload.
 */
export const listAgentRatings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ projectId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("agent_feedback")
      .select("message_id, rating")
      .eq("project_id", data.projectId)
      .eq("user_id", context.userId)
      .limit(500);
    if (error) return { ratings: {} as Record<string, 1 | -1> };
    const ratings: Record<string, 1 | -1> = {};
    for (const r of rows ?? []) {
      if (r.rating === 1 || r.rating === -1) ratings[r.message_id] = r.rating;
    }
    return { ratings };
  });

/**
 * Undo: put the project's preview back to a build the agent produced earlier
 * in this conversation. The HTML comes from the previous real build output,
 * and the write is scoped to the signed-in owner by RLS.
 */
export const restorePreviewHtml = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        projectId: z.string().uuid(),
        html: z.string().min(1).max(2_000_000),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("projects")
      .update({ preview_html: data.html })
      .eq("id", data.projectId)
      .eq("user_id", context.userId);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });
