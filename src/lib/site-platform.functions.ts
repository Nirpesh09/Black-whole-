// ---------------------------------------------------------------------------
// Site platform — owner API.
//
// This is the half that makes a published site OURS to run and THEIRS to own:
// publish a real file tree, edit any file afterwards, rename the address, put a
// password on it, read the messages its forms collected, and roll a bad publish
// back. Everything here is ownership-checked against the project row.
// ---------------------------------------------------------------------------

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { savedSiteFiles } from "./saved-site-files";
import { hashSitePassword, loadSite, normalizeSitePath, verifySiteLinks } from "./site-platform.server";
import { purgeSiteEdgeCache } from "./site-edge-cache.server";

const RESERVED = new Set([
  "www", "app", "api", "admin", "auth", "docs", "blog", "help", "status",
  "cdn", "assets", "static", "mail", "smtp", "ftp", "dev", "staging", "test",
  "dashboard", "workspace", "p", "s", "play", "pricing", "login", "signup",
]);

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function isValidSubdomain(value: string): boolean {
  return /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/.test(value) && !RESERVED.has(value);
}

async function ownedProject(projectId: string, userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("projects")
    .select("id, name, slug, user_id, published, preview_html")
    .eq("id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) throw new Error("Project not found");
  return data;
}

async function setConfig(
  projectId: string,
  userId: string,
  key: string,
  value: string | null,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // project_configs is a generic key/value store shared with other features and
  // is not in the generated types, so it is accessed untyped here.
  const cfg = supabaseAdmin as unknown as {
    from: (t: string) => any;
  };
  if (value === null) {
    await cfg.from("project_configs").delete().eq("project_id", projectId).eq("key", key);
    return;
  }
  const { data: existing } = await cfg
    .from("project_configs")
    .select("id")
    .eq("project_id", projectId)
    .eq("key", key)
    .maybeSingle();
  if (existing?.id) {
    await cfg.from("project_configs").update({ value }).eq("id", existing.id);
  } else {
    await cfg.from("project_configs").insert({ project_id: projectId, user_id: userId, key, value });
  }
}

async function readConfigs(projectId: string): Promise<Record<string, string>> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("project_configs")
    .select("key, value")
    .eq("project_id", projectId);
  const out: Record<string, string> = {};
  for (const row of (data ?? []) as Array<{ key: string; value: string | null }>) {
    if (row.key && row.value != null) out[row.key.toUpperCase()] = row.value;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Subdomain availability
// ---------------------------------------------------------------------------

export const checkSubdomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { subdomain: string }) =>
    z.object({ subdomain: z.string().min(1).max(40) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const candidate = slugify(data.subdomain);
    if (!candidate) return { ok: false as const, reason: "Use letters, numbers and dashes." };
    if (!isValidSubdomain(candidate)) {
      return { ok: false as const, reason: "That address is reserved or not allowed." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: slugHit }, { data: subHit }] = await Promise.all([
      supabaseAdmin.from("projects").select("id, user_id").ilike("slug", candidate).maybeSingle(),
      supabaseAdmin
        .from("project_configs")
        .select("project_id")
        .eq("key", "SUBDOMAIN")
        .ilike("value", candidate)
        .maybeSingle(),
    ]);
    const takenBy = slugHit?.user_id ?? subHit?.project_id ?? null;
    if (takenBy && (slugHit?.id ?? subHit?.project_id) !== undefined) {
      const mine = slugHit ? slugHit.user_id === context.userId : false;
      if (!mine) return { ok: false as const, reason: "That address is already taken." };
    }
    return { ok: true as const, subdomain: candidate };
  });

// ---------------------------------------------------------------------------
// Publish
// ---------------------------------------------------------------------------

export const publishSiteFiles = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    projectId: string;
    files: Record<string, string>;
    useSavedFiles?: boolean;
    siteName?: string;
    subdomain?: string;
    note?: string;
  }) =>
    z
      .object({
        projectId: z.string().uuid(),
        files: z.record(z.string(), z.string().max(2_000_000)),
        useSavedFiles: z.boolean().optional(),
        siteName: z.string().min(1).max(80).optional(),
        subdomain: z.string().min(1).max(40).optional(),
        note: z.string().max(200).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const project = await ownedProject(data.projectId, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // A re-opened workspace may only have preview_html in local state.
    // Publishing must read its durable pages, not treat that as the whole site.
    let sourceFiles = data.files;
    if (data.useSavedFiles) {
      const { data: rows, error } = await context.supabase.from("messages")
        .select("parts").eq("project_id", project.id)
        .in("role", ["file", "assistant"])
        .order("created_at", { ascending: false }).limit(200);
      if (error) throw new Error("Could not load saved project files. Nothing was published.");
      const saved = savedSiteFiles(rows ?? []);
      if (saved.length) sourceFiles = Object.fromEntries(saved.map(f => [f.path, f.content]));
    }
    // Normalise + drop anything that is not a real page or asset.
    const files: Record<string, string> = {};
    for (const [rawPath, content] of Object.entries(sourceFiles)) {
      const path = normalizeSitePath(rawPath);
      if (path === "/" || !path.includes(".")) continue;
      files[path] = content;
    }
    if (!files["/index.html"]) {
      throw new Error("The site needs an /index.html — build the homepage first.");
    }

    // Refuse to ship a site full of dead buttons. This is the difference between
    // a demo and a working website.
    const issues = verifySiteLinks(files);
    const blocking = issues.filter((i) => i.reason === "link points at a page that does not exist");
    if (blocking.length > 0) {
      return {
        ok: false as const,
        issues,
        error: `Fix ${blocking.length} broken link${blocking.length === 1 ? "" : "s"} before publishing.`,
      };
    }

    // Address: explicit subdomain, else existing, else derived from the name.
    const cfg = await readConfigs(project.id);
    const wanted = slugify(data.subdomain ?? cfg.SUBDOMAIN ?? data.siteName ?? project.name ?? "site");
    const slug = project.published && project.slug ? project.slug : wanted || "site";
    if (data.subdomain && isValidSubdomain(wanted)) {
      const { data: clash } = await supabaseAdmin
        .from("project_configs")
        .select("project_id")
        .eq("key", "SUBDOMAIN")
        .ilike("value", wanted)
        .maybeSingle();
      if (clash?.project_id && clash.project_id !== project.id) {
        throw new Error("That subdomain is already taken.");
      }
      await setConfig(project.id, context.userId, "SUBDOMAIN", wanted);
    }

    // Write the tree.
    await (supabaseAdmin as any).from("site_files").delete().eq("project_id", project.id);
    const rows = Object.entries(files).map(([path, content]) => ({
      project_id: project.id,
      path,
      content,
      content_type: path.endsWith(".html")
        ? "text/html; charset=utf-8"
        : path.endsWith(".css")
          ? "text/css; charset=utf-8"
          : path.endsWith(".js")
            ? "text/javascript; charset=utf-8"
            : "application/octet-stream",
    }));
    const { error: insertError } = await (supabaseAdmin as any).from("site_files").insert(rows);
    if (insertError) throw new Error(insertError.message);

    // Version snapshot.
    const { data: lastVersion } = await supabaseAdmin
      .from("site_versions")
      .select("version")
      .eq("project_id", project.id)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    const version = ((lastVersion?.version as number | undefined) ?? 0) + 1;
    await (supabaseAdmin as any).from("site_versions").insert({
      project_id: project.id,
      version,
      files,
      note: data.note ?? null,
    });

    await supabaseAdmin
      .from("projects")
      .update({
        published: true,
        published_html: files["/index.html"],
        slug,
        status: "published",
        ...(data.siteName ? { name: data.siteName } : {}),
      })
      .eq("id", project.id);
    const { recordPublish } = await import("./publish-log.server");
    await recordPublish(String(project.id), String(project.user_id));

    const subdomain = cfg.SUBDOMAIN ?? slug;
    // Edge-cache invalidation: the publish replaces the whole file tree,
    // so drop every cached URL for the old and the new slug. Best-effort
    // — the 60 s TTL is the backstop if the purge misses.
    try {
      await purgeSiteEdgeCache({
        slug,
        oldSlug: project.slug && project.slug !== slug ? project.slug : null,
        subdomains: [subdomain],
        customDomains: [cfg.CUSTOM_DOMAIN ?? null],
        filePaths: Object.keys(files),
      });
    } catch {
      // Purge must never fail a publish.
    }
    return {
      ok: true as const,
      version,
      slug,
      subdomain,
      url: `/s/${slug}/`,
      liveUrl: `https://${subdomain}.blackwhole.online`,
      warnings: issues.filter((i) => i.reason === "button has no action"),
    };
  });

export const unpublishSite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await ownedProject(data.projectId, context.userId);
    const site = await loadSite(data.projectId).catch(() => null);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("projects")
      .update({ published: false, status: "built" })
      .eq("id", data.projectId)
      .eq("user_id", context.userId);
    // Unpublishing must stop serving the cached copies too.
    if (site) {
      try {
        await purgeSiteEdgeCache({
          slug: site.slug,
          subdomains: [site.subdomain],
          customDomains: [site.customDomain],
          filePaths: Object.keys(site.files),
        });
      } catch {
        // Purge must never fail an unpublish.
      }
    }
    return { ok: true };
  });

// ---------------------------------------------------------------------------
// Owner console: read state, edit files, settings, inbox, rollback
// ---------------------------------------------------------------------------

export const getSiteConsole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const project = await ownedProject(data.projectId, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const cfg = await readConfigs(project.id);
    const [{ data: fileRows }, { data: versions }, { data: submissions }] = await Promise.all([
      (supabaseAdmin as any).from("site_files").select("path, content").eq("project_id", project.id),
      supabaseAdmin
        .from("site_versions")
        .select("version, created_at, note")
        .eq("project_id", project.id)
        .order("version", { ascending: false })
        .limit(20),
      supabaseAdmin
        .from("site_submissions")
        .select("id, form_name, payload, created_at, read")
        .eq("project_id", project.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    const files: Record<string, string> = {};
    for (const row of (fileRows ?? []) as Array<{ path: string; content: string }>) {
      files[row.path] = row.content;
    }
    const issues = Object.keys(files).length ? verifySiteLinks(files) : [];
    return {
      project: {
        id: project.id,
        name: project.name,
        slug: project.slug,
        published: project.published,
      },
      settings: {
        subdomain: cfg.SUBDOMAIN ?? slugify(project.name ?? "site"),
        access: (cfg.ACCESS ?? "public") as "public" | "unlisted" | "password",
        hasPassword: Boolean(cfg.PASSWORD_HASH),
        customDomain: cfg.CUSTOM_DOMAIN ?? null,
      },
      files,
      versions: versions ?? [],
      submissions: submissions ?? [],
      issues,
      liveUrl: `/s/${project.slug ?? project.id}/`,
      subdomainUrl: `https://${cfg.SUBDOMAIN ?? slugify(project.name ?? "site")}.blackwhole.online`,
    };
  });

export const saveSiteFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; path: string; content: string }) =>
    z
      .object({
        projectId: z.string().uuid(),
        path: z.string().min(1).max(200),
        content: z.string().max(2_000_000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const project = await ownedProject(data.projectId, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const path = normalizeSitePath(data.path);
    const { error } = await (supabaseAdmin as any).from("site_files").upsert(
      { project_id: project.id, path, content: data.content },
      { onConflict: "project_id,path" },
    );
    if (error) throw new Error(error.message);
    if (path === "/index.html") {
      await supabaseAdmin
        .from("projects")
        .update({ published_html: data.content })
        .eq("id", project.id);
    }
    // The console edits the live file tree directly, so drop the cached
    // copy of just this file (best-effort; the 60 s TTL is the backstop).
    try {
      const cfg = await readConfigs(project.id);
      await purgeSiteEdgeCache({
        slug: project.slug,
        subdomains: [cfg.SUBDOMAIN ?? null],
        customDomains: [cfg.CUSTOM_DOMAIN ?? null],
        filePaths: [path],
      });
    } catch {
      // Purge must never fail a save.
    }
    return { ok: true };
  });

export const deleteSiteFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; path: string }) =>
    z.object({ projectId: z.string().uuid(), path: z.string().min(1) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const project = await ownedProject(data.projectId, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (normalizeSitePath(data.path) === "/index.html") {
      throw new Error("The homepage cannot be deleted.");
    }
    await supabaseAdmin
      .from("site_files")
      .delete()
      .eq("project_id", project.id)
      .eq("path", normalizeSitePath(data.path));
    // The file is gone from the live tree — drop its cached copies so
    // the next request serves the 404 / fallback instead of the old page.
    try {
      const cfg = await readConfigs(project.id);
      await purgeSiteEdgeCache({
        slug: project.slug,
        subdomains: [cfg.SUBDOMAIN ?? null],
        customDomains: [cfg.CUSTOM_DOMAIN ?? null],
        filePaths: [normalizeSitePath(data.path)],
      });
    } catch {
      // Purge must never fail a delete.
    }
    return { ok: true };
  });

export const updateSiteSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    projectId: string;
    subdomain?: string;
    access?: "public" | "unlisted" | "password";
    password?: string;
    customDomain?: string | null;
  }) =>
    z
      .object({
        projectId: z.string().uuid(),
        subdomain: z.string().min(1).max(40).optional(),
        access: z.enum(["public", "unlisted", "password"]).optional(),
        password: z.string().max(120).optional(),
        customDomain: z.string().max(200).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const project = await ownedProject(data.projectId, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Capture the old addresses before any of them change, so the purge
    // below can drop the cached copies under both the old and the new one.
    const oldCfg = await readConfigs(project.id);

    if (data.subdomain) {
      const wanted = slugify(data.subdomain);
      if (!isValidSubdomain(wanted)) throw new Error("That address is not allowed.");
      const { data: clash } = await supabaseAdmin
        .from("project_configs")
        .select("project_id")
        .eq("key", "SUBDOMAIN")
        .ilike("value", wanted)
        .maybeSingle();
      if (clash?.project_id && clash.project_id !== project.id) {
        throw new Error("That address is already taken.");
      }
      await setConfig(project.id, context.userId, "SUBDOMAIN", wanted);
      // Keep the slug aligned so /s/<slug> and the subdomain stay the same site.
      await supabaseAdmin.from("projects").update({ slug: wanted }).eq("id", project.id);
    }

    if (data.access) {
      await setConfig(project.id, context.userId, "ACCESS", data.access);
      if (data.access === "password" && !data.password) {
        const cfg = await readConfigs(project.id);
        if (!cfg.PASSWORD_HASH) throw new Error("Set a password to make the site private.");
      }
    }
    if (data.password) {
      await setConfig(project.id, context.userId, "PASSWORD_HASH", await hashSitePassword(data.password));
    }
    if (data.customDomain !== undefined) {
      const clean = (data.customDomain ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, "");
      await setConfig(project.id, context.userId, "CUSTOM_DOMAIN", clean || null);
    }
    // Access / password / subdomain / custom-domain changes can all change
    // what a URL serves — including gating a previously public site — so
    // drop the cached copies under the old and the new addresses.
    // Best-effort: the 60 s TTL is the backstop.
    try {
      const site = await loadSite(project.id).catch(() => null);
      const newCfg = await readConfigs(project.id);
      const newSlug = data.subdomain ? slugify(data.subdomain) : project.slug;
      await purgeSiteEdgeCache({
        slug: newSlug,
        oldSlug: project.slug && project.slug !== newSlug ? project.slug : null,
        subdomains: [oldCfg.SUBDOMAIN ?? null, newCfg.SUBDOMAIN ?? null],
        customDomains: [oldCfg.CUSTOM_DOMAIN ?? null, newCfg.CUSTOM_DOMAIN ?? null],
        filePaths: site ? Object.keys(site.files) : ["/index.html"],
      });
    } catch {
      // Purge must never fail a settings save.
    }
    return { ok: true };
  });

export const rollbackSite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; version: number }) =>
    z.object({ projectId: z.string().uuid(), version: z.number().int().positive() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const project = await ownedProject(data.projectId, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: version } = await supabaseAdmin
      .from("site_versions")
      .select("files")
      .eq("project_id", project.id)
      .eq("version", data.version)
      .maybeSingle();
    if (!version?.files) throw new Error("That version is not available.");
    const files = version.files as Record<string, string>;
    await (supabaseAdmin as any).from("site_files").delete().eq("project_id", project.id);
    await (supabaseAdmin as any).from("site_files").insert(
      Object.entries(files).map(([path, content]) => ({
        project_id: project.id,
        path,
        content,
      })),
    );
    await supabaseAdmin
      .from("projects")
      .update({ published_html: files["/index.html"] ?? null })
      .eq("id", project.id);
    // The rollback replaces the live file tree — drop the cached copies
    // so the old version is served, not the version it replaces.
    try {
      const cfg = await readConfigs(project.id);
      await purgeSiteEdgeCache({
        slug: project.slug,
        subdomains: [cfg.SUBDOMAIN ?? null],
        customDomains: [cfg.CUSTOM_DOMAIN ?? null],
        filePaths: Object.keys(files),
      });
    } catch {
      // Purge must never fail a rollback.
    }
    return { ok: true, version: data.version };
  });

export const listSiteSubmissions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const project = await ownedProject(data.projectId, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows } = await supabaseAdmin
      .from("site_submissions")
      .select("id, form_name, payload, created_at, read")
      .eq("project_id", project.id)
      .order("created_at", { ascending: false })
      .limit(200);
    return rows ?? [];
  });

export const markSubmissionsRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; ids?: string[] }) =>
    z.object({ projectId: z.string().uuid(), ids: z.array(z.string().uuid()).optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const project = await ownedProject(data.projectId, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let query = supabaseAdmin
      .from("site_submissions")
      .update({ read: true })
      .eq("project_id", project.id);
    if (data.ids?.length) query = query.in("id", data.ids);
    await query;
    return { ok: true };
  });

export const verifySite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const project = await ownedProject(data.projectId, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows } = await supabaseAdmin
      .from("site_files")
      .select("path, content")
      .eq("project_id", project.id);
    const files: Record<string, string> = {};
    for (const row of (rows ?? []) as Array<{ path: string; content: string }>) {
      files[row.path] = row.content;
    }
    return { issues: verifySiteLinks(files) };
  });
