import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { sanitizeUserText } from "@/lib/ai-errors";

/** Stored pre-redesign error messages embedded the serving backend and
 *  internal secret names. Scrub exactly those strings on read (signature
 *  match only — file contents and normal chat text are never rewritten). */
function scrubLegacyErrorParts(parts: unknown): unknown {
  const looksLegacy = (s: string) =>
    s.includes("(model:") ||
    s.includes("AI gateway") ||
    s.includes("LOVABLE_API_KEY") ||
    s.includes("needs to be re-issued");
  if (typeof parts === "string") {
    return looksLegacy(parts) ? sanitizeUserText(parts, 500) : parts;
  }
  if (Array.isArray(parts)) {
    return parts.map((p) => scrubLegacyErrorParts(p));
  }
  // Stored parts can be a nested object (e.g. { ui: [{ data: { text } }] }) —
  // recurse so the legacy string is scrubbed wherever it actually lives.
  if (parts && typeof parts === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(parts as Record<string, unknown>)) {
      out[k] = scrubLegacyErrorParts(v);
    }
    return out;
  }
  return parts;
}

function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "site";
}

export const createProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { prompt: string }) =>
    z.object({ prompt: z.string().min(1).max(4000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: project, error } = await supabase
      .from("projects")
      .insert({
        user_id: userId,
        prompt: data.prompt,
        name: "New Project",
        status: "draft",
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    await supabase.from("messages").insert({
      project_id: project.id,
      user_id: userId,
      role: "user",
      content: data.prompt,
    });

    return project;
  });

export const getProject = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: project, error } = await supabase
      .from("projects")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return project;
  });

export const listProjects = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data } = await supabase
      .from("projects")
      .select("id, name, slug, status, published, updated_at, prompt, preview_html")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });
    // Game builds live in the Game Builder ("Your games"), not the site list.
    let gameProjectIds: string[] = [];
    try {
      const { data: linked } = await supabase
        .from("games")
        .select("project_id")
        .eq("user_id", userId)
        .not("project_id", "is", null);
      gameProjectIds = (linked ?? []).map((g) => g.project_id as string);
    } catch {
      /* games table missing — show everything */
    }
    const filtered = gameProjectIds.length
      ? (data ?? []).filter((pr) => !gameProjectIds.includes(pr.id))
      : (data ?? []);
    return filtered;
  });

export const getMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) =>
    z.object({ projectId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: messages } = await supabase
      .from("messages")
      .select("*")
      .eq("project_id", data.projectId)
      .order("created_at", { ascending: true });
    return (messages ?? []).map((m) => ({
      ...m,
      parts: scrubLegacyErrorParts((m as { parts?: unknown }).parts),
      content:
        typeof (m as { content?: unknown }).content === "string"
          ? scrubLegacyErrorParts((m as { content: string }).content)
          : (m as { content?: unknown }).content,
    })) as NonNullable<typeof messages>;
  });

export const deleteProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("projects")
      .delete()
      .eq("id", data.id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const publishProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; siteName: string }) =>
    z
      .object({ projectId: z.string().uuid(), siteName: z.string().min(1).max(60) })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: project, error: fetchErr } = await supabase
      .from("projects")
      .select("*")
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);
    if (!project) throw new Error("Project not found");
    if (!project.preview_html) throw new Error("Nothing to publish yet — build something first.");

    // Slug stability (slice 2): a published project's public address
    // (/p/<slug> on this site) never changes on republish. If the project
    // already has a slug and is published, keep it — even if the name typed
    // in the publish dialog differs. A rename must not silently move the
    // live URL. Only an explicit rename action may change a published slug,
    // and no such action exists today.
    let slug: string;
    if (project.published && project.slug) {
      slug = project.slug;
    } else {
      // First publish: build the slug from the owner's chosen name +
      // the project name.
      const { data: profile } = await supabase
        .from("profiles")
        .select("display_name")
        .eq("id", userId)
        .maybeSingle();
      const ownerSlug = slugify(profile?.display_name ?? "cosmic");
      const projectSlug = slugify(data.siteName);
      const base = projectSlug.startsWith(ownerSlug)
        ? projectSlug
        : `${ownerSlug}-${projectSlug}`.slice(0, 50);

      slug = base;
      let attempt = 0;
      // Ensure unique slug
      while (attempt < 20) {
        const { data: clash } = await supabase
          .from("projects")
          .select("id")
          .eq("slug", slug)
          .neq("id", data.projectId)
          .maybeSingle();
        if (!clash) break;
        attempt += 1;
        slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
      }
    }

    const { data: updated, error } = await supabase
      .from("projects")
      .update({
        name: data.siteName,
        slug,
        published: true,
        published_html: project.preview_html,
        status: "published",
      })
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .select()
      .single();
    if (error) throw new Error(error.message);

    return { slug: updated.slug, name: updated.name };
  });
