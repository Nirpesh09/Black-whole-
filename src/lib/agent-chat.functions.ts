import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";

function slugify(input: string) {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "site"
  );
}

// Get or create the user's single Black Whole Agent.
export const ensureAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: existing } = await supabase
      .from("agents")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (existing) return existing;

    const { data, error } = await supabase
      .from("agents")
      .insert({
        user_id: userId,
        name: "Black Whole Superagent",
        description: "Your 24/7 chat-first AI operator",
        instructions:
          "Be proactive and grounded. Build real websites when asked, search the web for current facts, and answer questions about the user's projects using their actual data.",
        status: "active",
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  });

// Load chat history for an agent, mapped to AI SDK UIMessage shape.
export const getAgentMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows } = await supabase
      .from("agent_messages")
      .select("id, role, content, tool_calls, created_at")
      .eq("agent_id", data.agentId)
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(200);

    return (rows ?? []).map((r) => {
      const parts = (
        Array.isArray(r.tool_calls) && (r.tool_calls as unknown[]).length
          ? r.tool_calls
          : [{ type: "text", text: r.content ?? "" }]
      ) as Json;
      return { id: r.id, role: r.role as string, parts };
    });
  });

// Structured project context for an @mentioned project (PART 2).
export const getProjectContext = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) =>
    z.object({ projectId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: project } = await supabase
      .from("projects")
      .select("id, name, prompt, slug, status, published, preview_html, published_html, updated_at")
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!project) throw new Error("Project not found");

    const { data: autos } = await supabase
      .from("agent_automations")
      .select("name, type, status, last_run")
      .eq("user_id", userId)
      .limit(20);

    const html = project.published_html || project.preview_html || "";
    return {
      id: project.id,
      name: project.name,
      brief: project.prompt,
      status: project.status,
      published: project.published,
      url_path: project.slug ? `/p/${project.slug}` : null,
      updated_at: project.updated_at,
      has_content: !!html,
      automations: autos ?? [],
    };
  });

// Version history of generated sites for an agent.
export const listGeneratedVersions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows } = await supabase
      .from("agent_generated_sites")
      .select("id, prompt, version, project_id, created_at")
      .eq("agent_id", data.agentId)
      .eq("user_id", userId)
      .order("version", { ascending: false })
      .limit(50);
    return rows ?? [];
  });

export const getGeneratedSite = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { siteId: string }) =>
    z.object({ siteId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: site } = await supabase
      .from("agent_generated_sites")
      .select("*")
      .eq("id", data.siteId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!site) throw new Error("Version not found");
    return site;
  });

// Publish a generated version into a real project (reuses the /p/:slug pipeline).
export const publishGeneratedSite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { siteId: string; siteName: string }) =>
    z
      .object({ siteId: z.string().uuid(), siteName: z.string().min(1).max(60) })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: site } = await supabase
      .from("agent_generated_sites")
      .select("*")
      .eq("id", data.siteId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!site) throw new Error("Version not found");

    // Reuse the mentioned project, or create a fresh one.
    let projectId = site.project_id;
    if (projectId) {
      const { data: proj } = await supabase
        .from("projects")
        .select("id")
        .eq("id", projectId)
        .eq("user_id", userId)
        .maybeSingle();
      if (!proj) projectId = null;
    }
    if (!projectId) {
      const { data: created, error: createErr } = await supabase
        .from("projects")
        .insert({
          user_id: userId,
          name: data.siteName,
          prompt: site.prompt,
          status: "draft",
          preview_html: site.generated_code,
        })
        .select("id")
        .single();
      if (createErr) throw new Error(createErr.message);
      projectId = created.id;
    } else {
      await supabase
        .from("projects")
        .update({ preview_html: site.generated_code, name: data.siteName })
        .eq("id", projectId)
        .eq("user_id", userId);
    }

    // Build a unique public slug: {owner}-{project}
    const { data: profile } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", userId)
      .maybeSingle();
    const ownerSlug = slugify(profile?.display_name ?? "warp");
    const projectSlug = slugify(data.siteName);
    const base = projectSlug.startsWith(ownerSlug)
      ? projectSlug
      : `${ownerSlug}-${projectSlug}`.slice(0, 50);

    let slug = base;
    let attempt = 0;
    while (attempt < 20) {
      const { data: clash } = await supabase
        .from("projects")
        .select("id")
        .eq("slug", slug)
        .neq("id", projectId)
        .maybeSingle();
      if (!clash) break;
      attempt += 1;
      slug = `${base}-${attempt}`.slice(0, 50);
    }

    const { error: pubErr } = await supabase
      .from("projects")
      .update({
        slug,
        published: true,
        published_html: site.generated_code,
        status: "published",
      })
      .eq("id", projectId)
      .eq("user_id", userId);
    if (pubErr) throw new Error(pubErr.message);
    const { recordPublish } = await import("./publish-log.server");
    await recordPublish(projectId, userId);

    return { projectId, slug, path: `/p/${slug}` };
  });
