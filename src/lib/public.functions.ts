import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";

function publicClient() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY)!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

export const getShowcase = createServerFn({ method: "GET" }).handler(async () => {
  const supabase = publicClient();
  const { data: projects } = await supabase
    .from("projects")
    .select("id, name, slug, updated_at, user_id")
    .eq("published", true)
    .order("updated_at", { ascending: false })
    .limit(48);

  if (!projects || projects.length === 0) return [];

  const userIds = [...new Set(projects.map((p) => p.user_id))];
  // Read only non-sensitive author fields via the service role (profiles are not publicly readable).
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Prompts ride along on the same privileged read: the anon-facing grants
  // intentionally exclude the prompt column (full AI build prompts are not
  // public API data), so the showcase fetches them server-side instead.
  const { data: promptRows } = await supabaseAdmin
    .from("projects")
    .select("id, prompt")
    .in("id", projects.map((p) => p.id));
  const promptMap = new Map((promptRows ?? []).map((r) => [r.id, r.prompt]));
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, display_name, avatar_url")
    .in("id", userIds);

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));

  // Unlisted projects (Tools → Publishing → Visibility) stay reachable by
  // their direct link but leave the public showcase.
  const { data: visRows } = await supabaseAdmin
    .from("project_configs")
    .select("project_id, value")
    .eq("key", "VISIBILITY")
    .eq("value", "unlisted")
    .in("project_id", projects.map((p) => p.id));
  const unlisted = new Set((visRows ?? []).map((r) => r.project_id));

  return projects
    .filter((p) => !unlisted.has(p.id))
    .map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    prompt: promptMap.get(p.id) ?? "",
    updated_at: p.updated_at,
    author: profileMap.get(p.user_id)?.display_name ?? "Black Whole Builder",
  }));
});

export const getPublishedSite = createServerFn({ method: "GET" })
  .inputValidator((d: { slug: string }) => z.object({ slug: z.string().min(1).max(60) }).parse(d))
  .handler(async ({ data }) => {
    const supabase = publicClient();
    const { data: project } = await supabase
      .from("projects")
      .select("name, slug, published_html, user_id, published")
      .eq("slug", data.slug)
      .eq("published", true)
      .maybeSingle();
    if (!project) return null;
    // Badge removal follows the site OWNER's plan, never the viewer's.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: sub } = await supabaseAdmin
      .from("subscriptions")
      .select("plan, status")
      .eq("user_id", project.user_id)
      .maybeSingle();
    const active = sub && ["active", "trialing"].includes(String(sub.status ?? ""));
    const owner_plan = active ? String(sub.plan ?? "free") : "free";
    return {
      owner_plan,
      name: project.name,
      slug: project.slug,
      html: project.published_html,
      owner_id: project.user_id,
    };
  });
