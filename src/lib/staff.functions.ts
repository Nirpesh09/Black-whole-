import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** The caller's staff position (or null for a normal member). */
export const getMyStaffRole = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getStaffRole } = await import("./staff.server");
    return { staffRole: await getStaffRole(context.supabase, context.userId) };
  });
