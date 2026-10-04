import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { signPreviewToken } from "@/lib/preview-token.server";
import { z } from "zod";

/**
 * Mints a short-lived signed URL for the Node-served workspace preview.
 * The caller must own the project; the token binds project + owner + expiry.
 */
export const getPreviewUrl = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) =>
    z.object({ projectId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: project, error } = await supabase
      .from("projects")
      .select("id, user_id")
      .eq("id", data.projectId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!project || project.user_id !== userId) return null;

    const token = signPreviewToken(project.id, userId);
    return `/api/preview/${project.id}?u=${encodeURIComponent(userId)}&t=${encodeURIComponent(token)}`;
  });
