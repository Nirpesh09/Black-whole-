import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { sanitizeUserText } from "@/lib/ai-errors";
import { canUseNativeDraftFiles } from "@/lib/native-draft-preview";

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
      // Stored parts come from chat requests: never let a key rewire the
      // copy's prototype for whoever reads the history next.
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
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

/** Free-plan website cap (plans.ts: free includes "3 websites"). */
export const FREE_PROJECT_LIMIT = 3;

/**
 * True when the caller may read this project: the owner, or an accepted
 * collaborator (RLS policy "Collaborators read shared projects" agrees —
 * this is the explicit handler-side check so a missing or misapplied
 * policy cannot turn the endpoint into a cross-user read).
 */
async function canReadProject(
  supabase: SupabaseClient<Database>,
  projectId: string,
  userId: string,
): Promise<boolean> {
  const { data: owned } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  if (owned) return true;
  const { data: shared } = await supabase
    .from("project_collaborators")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .eq("status", "accepted")
    .maybeSingle();
  return !!shared;
}

export const createProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { prompt: string }) =>
    z.object({ prompt: z.string().min(1).max(4000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Free-plan limit: 3 websites (plans.ts). Paid plans and the owner
    // (resolveIdentity reports the owner as premium) are unlimited.
    // Counted on the projects table, so imports and game-linked projects
    // count toward the same 3.
    const { resolveIdentity } = await import("@/lib/identity.server");
    const identity = await resolveIdentity(userId).catch(() => null);
    if ((identity?.plan ?? "free") === "free") {
      const { count } = await supabase
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);
      if ((count ?? 0) >= FREE_PROJECT_LIMIT) {
        throw new Error(
          "The Free plan includes up to 3 websites. Upgrade to Pro to create more.",
        );
      }
    }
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
    const { supabase, userId } = context;
    // Explicit owner filter first; accepted collaborators may read a
    // shared project too (canReadProject). RLS is the backstop, not the
    // only check — the old code selected by id alone.
    const { data: owned } = await supabase
      .from("projects")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (owned) return owned;
    if (!(await canReadProject(supabase, data.id, userId))) return null;
    const { data: shared, error } = await supabase
      .from("projects")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return shared;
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
    const { supabase, userId } = context;
    // Explicit access check: owner or accepted collaborator (RLS policy
    // "Collaborators read shared messages" agrees). The old code selected
    // by project_id alone.
    if (!(await canReadProject(supabase, data.projectId, userId))) return [];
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

export const listProjectFiles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) =>
    z.object({ id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!(await canReadProject(supabase, data.id, userId))) return [];
    // Project files are durable records in the messages table (role
    // "file", one row per file per file set). Same read as build-chat's
    // loadFiles: the newest file_set_id wins, newest row per path.
    // The Files panel used to show only a single index.html for
    // background runs: it was fed solely by the foreground
    // build_website output (onSite), and the project row carries no
    // file list — so files build_website/write_file had persisted were
    // invisible until the run ended and history reloaded with tool
    // parts (2026-12-05 Max live test: styles.css/script.js written
    // and tool-done, panel showed only index.html). This is the ground
    // truth the panel reads now.
    const { data: rows } = await supabase
      .from("messages")
      .select("parts")
      .eq("project_id", data.id)
      .eq("role", "file")
      .order("created_at", { ascending: false })
      .limit(200);
    const fileRow = (rows ?? []).find((r) => {
      const parts = r.parts as { project_file?: { file_set_id?: string } } | null;
      return !!parts?.project_file?.file_set_id;
    });
    const fileSetId = (
      fileRow?.parts as { project_file?: { file_set_id?: string } } | undefined
    )?.project_file?.file_set_id;
    if (fileSetId) {
      const files = (rows ?? [])
        .map(
          (r) =>
            (r.parts ?? {}) as {
              project_file?: { file_set_id?: string; path?: string; content?: string };
            },
        )
        .filter((parts) => parts.project_file?.file_set_id === fileSetId)
        .map((parts) => ({
          path: parts.project_file?.path ?? "",
          content: parts.project_file?.content ?? "",
        }))
        .filter((f) => f.path && typeof f.content === "string")
        .filter((f, i, all) => all.findIndex((o) => o.path === f.path) === i);
      if (files.length) return files;
    }
    // Backward compatibility for builds created before durable file records.
    const { data: legacy } = await supabase
      .from("messages")
      .select("parts")
      .eq("project_id", data.id)
      .eq("role", "assistant")
      .order("created_at", { ascending: false })
      .limit(200);
    for (const r of legacy ?? []) {
      const parts = (r.parts ?? {}) as { code?: Array<{ path: string; content: string }> };
      if (Array.isArray(parts.code) && parts.code.length) return parts.code;
    }
    // Native Superagent drafts have a separate file store. Check ownership
    // again: collaborators can read builder files, not native draft files.
    const { data: ownDraft } = await supabase
      .from("projects")
      .select("published, preview_html")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!canUseNativeDraftFiles(ownDraft, false)) return [];
    const { data: nativeFiles } = await supabase
      .from("site_files")
      .select("path, content")
      .eq("project_id", data.id)
      .order("path")
      .limit(200);
    return (nativeFiles ?? []).map((file) => ({ ...file, source: "native-site" as const }));
  });

export const renameProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { projectId: string; name: string }) =>
    z.object({ projectId: z.string().uuid(), name: z.string().trim().min(1).max(60) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: project, error } = await supabase
      .from("projects")
      .update({ name: data.name })
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .select("name")
      .maybeSingle();
    if (error) throw new Error("Could not save the project name.");
    if (!project) throw new Error("Only the project owner can rename it.");
    return project;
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
    const { recordPublish } = await import("./publish-log.server");
    await recordPublish(data.projectId, userId);

    return { slug: updated.slug, name: updated.name };
  });
