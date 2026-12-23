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
 * Counts are restricted to the caller’s projects, visible published projects, and opted-in public profiles.
 */
export const platformStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const [projects, builders, published] = await Promise.all([
        context.supabase
          .from("projects")
          .select("id", { count: "exact", head: true })
          .eq("user_id", context.userId),
        supabaseAdmin
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("is_public", true),
        context.supabase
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

export type BuildActivity = {
  /** ISO timestamps of every project this user created in the last 365 days. */
  timestamps: string[];
  /** Total projects this user has ever created. */
  total: number;
};

/**
 * Timestamps of the signed-in user's own builds for the dashboard activity
 * charts (365-day window). Own rows only, straight through RLS.
 */
export const userBuildActivity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    try {
      const since = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
      const [recent, total] = await Promise.all([
        supabase
          .from("projects")
          .select("created_at")
          .eq("user_id", userId)
          .gte("created_at", since),
        supabase
          .from("projects")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId),
      ]);
      return {
        timestamps: (recent.data ?? []).map((r: { created_at: string }) => r.created_at),
        total: total.count ?? 0,
      } satisfies BuildActivity;
    } catch {
      return { timestamps: [], total: 0 } satisfies BuildActivity;
    }
  });
