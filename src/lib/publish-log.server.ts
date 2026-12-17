// Server-only record of real publishes. Badges that reward publishing count
// rows here (written with the service role only), never the `published`
// flag on a project, which its owner can change directly.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type LogClient = {
  from: (table: string) => {
    upsert: (
      row: Record<string, unknown>,
      opts: { onConflict: string },
    ) => PromiseLike<{ error: { message: string } | null }>;
    select: (cols: string) => {
      eq: (
        col: string,
        value: string,
      ) => PromiseLike<{ data: { project_id: string }[] | null; error: { message: string } | null }>;
    };
  };
};

const log = supabaseAdmin as unknown as LogClient;

/** Call after a publish succeeded. Never throws: a publish must not fail on bookkeeping. */
export async function recordPublish(projectId: string, userId: string): Promise<void> {
  try {
    const { error } = await log
      .from("site_publish_log")
      .upsert(
        { project_id: projectId, user_id: userId, published_at: new Date().toISOString() },
        { onConflict: "project_id" },
      );
    if (error) console.warn("[publish-log] not recorded:", error.message);
  } catch (err) {
    console.warn("[publish-log] not recorded:", err);
  }
}

/**
 * How many of the user's projects went through a real publish and are still
 * live. Returns null when the record is unavailable so the caller can decide.
 */
export async function countRecordedPublishes(userId: string): Promise<number | null> {
  try {
    const { data, error } = await log.from("site_publish_log").select("project_id").eq("user_id", userId);
    if (error || !data) return null;
    const ids = [...new Set(data.map((r) => r.project_id))];
    if (ids.length === 0) return 0;
    const { count, error: countErr } = await supabaseAdmin
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("published", true)
      .in("id", ids);
    if (countErr) return null;
    return count ?? 0;
  } catch {
    return null;
  }
}
