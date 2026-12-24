import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import { configuredSupabasePair } from "@/lib/supabase-endpoint.server";

function publicClient() {
  const { url, key } = configuredSupabasePair();
  return createClient<Database>(
    url,
    key,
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
  // Security (critical, 2026-12-03): full AI build prompts are NOT public
  // API data and no UI ever renders them — the showcase only shows the
  // site name and author. The old code fetched every published project's
  // prompt through the service role and returned it to anyone, so any
  // visitor could read private project prompts. Prompts are no longer
  // fetched or returned here at all.
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, display_name, avatar_url")
    .eq("is_public", true)
    .in("id", userIds);

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));

  // Unlisted projects (Tools → Publishing → Visibility) stay reachable by
  // their direct link but leave the public showcase.
  const { data: visRows, error: visError } = await supabaseAdmin
    .from("project_configs")
    .select("project_id, value")
    .in("key", ["ACCESS", "SITE_ACCESS", "VISIBILITY"])
    .in("project_id", projects.map((p) => p.id));
  if (visError || !visRows) return [];
  const unlisted = new Set(visRows.filter((r) => r.value?.trim().toLowerCase() !== "public").map((r) => r.project_id));

  return projects
    .filter((p) => !unlisted.has(p.id))
    .map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    updated_at: p.updated_at,
    author: profileMap.get(p.user_id)?.display_name ?? "Black Whole Builder",
  }));
});

/**
 * First-party pageview beacon for published sites. Injected at serve time —
 * never stored in published_html — so it applies to every already-published
 * site with no republish, and it is only ever added here (the one place
 * published HTML is served first-party), never to the app's own pages or to
 * the owner-only preview. The snippet reports the page path (hash routes like
 * #/about count as their own page; the srcDoc frame's own URL is meaningless)
 * and fires exactly once per page load via an Image request to
 * /api/site-view, which validates the project and records the view.
 */
function injectViewBeacon(html: string, projectId: string, origin: string): string {
  if (!html || html.includes("/api/site-view")) return html;
  const beacon =
    `<script>(function(){try{var p="/";var h=window.location.hash||"";` +
    `if(h.indexOf("#/")===0){p=h.slice(1).split("?")[0]||"/";}` +
    `else if(window.location.pathname&&window.location.pathname!=="/"&&window.location.pathname.indexOf("srcdoc")===-1){p=window.location.pathname;}` +
    `var i=new Image();i.src="${origin}/api/site-view?p=${projectId}&path="+encodeURIComponent(p)+` +
    `"&ref="+encodeURIComponent(document.referrer||"");}catch(e){}})();</script>`;
  const bodyClose = html.search(/<\/body\s*>/i);
  if (bodyClose >= 0) return html.slice(0, bodyClose) + beacon + html.slice(bodyClose);
  const htmlClose = html.search(/<\/html\s*>/i);
  if (htmlClose >= 0) return html.slice(0, htmlClose) + beacon + html.slice(htmlClose);
  return html + beacon;
}

/** Absolute origin of this app for the beacon URL (falls back to production). */
function appOrigin(request: Request | null): string {
  try {
    return request ? new URL(request.url).origin : "https://blackwhole.online";
  } catch {
    return "https://blackwhole.online";
  }
}

/**
 * Slice 3 — extract the published site's OWN head for the served page.
 * The old head ignored the site entirely and served Black Whole
 * boilerplate to crawlers/social, even for a perfectly SEO'd build.
 * Extraction is regex-only and failure-proof: anything unparseable
 * yields null fields and the caller falls back to the generic text.
 */
function extractMetaContent(html: string, attr: string, value: string): string | null {
  const patterns = [
    new RegExp(`<meta[^>]*${attr}=["']${value}["'][^>]*content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]*content=["']([^"']+)["'][^>]*${attr}=["']${value}["']`, "i"),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]?.trim()) return m[1].trim();
  }
  return null;
}

export function extractPublishedHead(html: string | null): {
  title: string | null;
  description: string | null;
  ogImage: string | null;
} {
  if (!html) return { title: null, description: null, ogImage: null };
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return {
    title: titleMatch?.[1]?.replace(/\s+/g, " ").trim() || null,
    description: extractMetaContent(html, "name", "description"),
    ogImage: extractMetaContent(html, "property", "og:image"),
  };
}

/**
 * Load a published site for the legacy /p/<slug> wrapper.
 *
 * Security (critical, 2026-12-12): this used to read published_html
 * through the anon client and return it for ANY published slug, so a
 * password-protected site's homepage was readable by anyone who knew
 * its name — the ACCESS setting in project_configs was never checked.
 * The row is now read via the service role (the anon grant on
 * published_html is dropped in the schema) and the same gate cookie
 * the serving path checks (hasSiteAccess) decides whether the HTML —
 * and the SEO head extracted from it — may leave the server. A locked
 * site returns gated: true with no html; the subdomain / /p/<slug>/
 * gate handles the actual unlock.
 */
export async function loadPublishedSite(slug: string, request: Request | null) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: project } = await supabaseAdmin
    .from("projects")
    .select("id, name, slug, user_id, published")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (!project) return null;
  // Badge removal follows the site OWNER's plan, never the viewer's.
  const { data: sub } = await supabaseAdmin
    .from("subscriptions")
    .select("plan, status")
    .eq("user_id", project.user_id)
    .maybeSingle();
  const active = sub && ["active", "trialing"].includes(String(sub.status ?? ""));
  // Only expose whether the badge shows, never the owner's actual plan.
  // Only whether the "Made with" badge is hidden; never the plan or status.
  const hide_badge = Boolean(active && String(sub.plan ?? "free") !== "free");
  const { data: cfgRows, error: cfgError } = await supabaseAdmin
    .from("project_configs")
    .select("key, value")
    .eq("project_id", project.id)
    .in("key", ["ACCESS", "SITE_ACCESS", "VISIBILITY", "PASSWORD_HASH"]);
  const cfg = Object.fromEntries((cfgRows ?? []).map((r) => [r.key.toUpperCase(), r.value]));
  const { hasSiteAccess, publicationAccess } = await import("@/lib/site-platform.server");
  const access = publicationAccess(cfg);
  const gated = Boolean(cfgError) || !cfgRows || (access === "password" &&
    (!request || !hasSiteAccess(request, {
      slug: project.slug ?? slug,
      access,
      passwordHash: cfg.PASSWORD_HASH ?? null,
    })));
  if (gated) {
    return {
      hide_badge,
      name: project.name,
      slug: project.slug,
      seo: { title: null, description: null, ogImage: null },
      html: null,
      owner_id: project.user_id,
      gated: true,
    };
  }
  // Read the document only after the gate succeeds. Re-check publication
  // and slug so a concurrent unpublish or rename cannot return an old page.
  const { data: page, error: pageError } = await supabaseAdmin
    .from("projects")
    .select("published_html")
    .eq("id", project.id)
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (pageError || !page) return null;
  const seo = extractPublishedHead(page.published_html);
  return {
    hide_badge,
    name: project.name,
    slug: project.slug,
    seo,
    html: page.published_html
      ? injectViewBeacon(page.published_html, project.id, appOrigin(request))
      : page.published_html,
    owner_id: project.user_id,
    gated: false,
  };
}

export const getPublishedSite = createServerFn({ method: "GET" })
  .inputValidator((d: { slug: string }) => z.object({ slug: z.string().min(1).max(60) }).parse(d))
  .handler(async ({ data }) => {
    let request: Request | null = null;
    try {
      const { getRequest } = await import("@tanstack/react-start/server");
      request = getRequest();
    } catch {
      request = null;
    }
    return loadPublishedSite(data.slug, request);
  });
