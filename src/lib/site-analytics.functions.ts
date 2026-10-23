import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Per-project visitor stats for published sites (Tools → Monitoring →
 * Visitors). Reads the `site_pageview` rows that GET /api/site-view records
 * into user_behavior_events. Every number is aggregated from real stored
 * events for a project the caller owns — nothing is estimated.
 *
 * Aggregation is in-memory over a bounded row window (newest 10,000 views);
 * plenty for a per-project card at this scale.
 */

export type SiteVisitors = {
  total: number;
  last7Days: number;
  topPages: { path: string; views: number }[];
};

const EMPTY: SiteVisitors = { total: 0, last7Days: 0, topPages: [] };
const MAX_ROWS = 10_000;

export const getSiteVisitors = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<SiteVisitors> => {
    // Ownership gate: stats are only ever returned for the caller's own
    // projects. The events query below is additionally scoped by user_id, so
    // rows could never leak across accounts even without this check.
    const { data: project } = await context.supabase
      .from("projects")
      .select("id")
      .eq("id", data.projectId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!project) return EMPTY;

    const { data: rows } = await context.supabase
      .from("user_behavior_events")
      .select("event_target, created_at")
      .eq("user_id", context.userId)
      .eq("project_id", data.projectId)
      .eq("event_type", "site_pageview")
      .order("created_at", { ascending: false })
      .limit(MAX_ROWS);
    if (!rows || rows.length === 0) return EMPTY;

    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let last7Days = 0;
    const byPath = new Map<string, number>();
    for (const row of rows) {
      if (new Date(row.created_at).getTime() >= weekAgo) last7Days += 1;
      const path = row.event_target || "/";
      byPath.set(path, (byPath.get(path) ?? 0) + 1);
    }

    const topPages = [...byPath.entries()]
      .map(([path, views]) => ({ path, views }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 5);

    return { total: rows.length, last7Days, topPages };
  });
