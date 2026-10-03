import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type PlatformStats = {
  projects: number;
  builders: number;
  published: number;
};

/**
 * Modest, honest platform numbers for the studio dashboard — the same idea
 * as the proof section on the marketing home, but always live from the DB.
 * Any signed-in user can read the aggregate counts; no rows are exposed.
 */
export const platformStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const [projects, builders, published] = await Promise.all([
        supabaseAdmin.from("projects").select("id", { count: "exact", head: true }),
        supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
        supabaseAdmin
          .from("projects")
          .select("id", { count: "exact", head: true })
          .eq("published", true),
      ]);
      return {
        projects: projects.count ?? 0,
        builders: builders.count ?? 0,
        published: published.count ?? 0,
      } satisfies PlatformStats;
    } catch {
      return { projects: 0, builders: 0, published: 0 } satisfies PlatformStats;
    }
  });
