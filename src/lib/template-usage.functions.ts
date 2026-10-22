import { createServerFn } from "@tanstack/react-start";

/**
 * Real template usage counts for the public gallery.
 *
 * Counts come from user_behavior_events rows with event_type "template_use"
 * (written by BuildChat via trackBehavior when a fresh template workspace
 * opens). Read through the service-role client because the gallery is a
 * public page — signed-out visitors should see the same counts. Only
 * aggregate counts leave the server; no user data is exposed.
 */
export const getTemplateUsageCounts = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("user_behavior_events")
    .select("event_target")
    .eq("event_type", "template_use")
    .not("event_target", "is", null)
    .limit(10000);
  if (error) return {} as Record<string, number>;
  const counts: Record<string, number> = {};
  for (const row of data ?? []) {
    const id = row.event_target;
    if (id) counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
});
