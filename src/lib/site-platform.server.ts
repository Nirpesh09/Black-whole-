// ---------------------------------------------------------------------------
// Site platform — the runtime that serves a user's published site.
//
// Runs in src/server.ts BEFORE the React app, so a published site answers with
// its own HTML, its own status codes and its own headers. Nothing about the
// Black Whole app shell leaks into it (no "Made with" wrapper, no iframe), which
// is what makes it a website instead of a screenshot of one.
//
// Two addresses reach the same runtime:
//   * <slug>.blackwhole.online  — the real address (needs a wildcard DNS record)
//   * /s/<slug>/...             — works today, no DNS required
//
// Everything here is failure-tolerant: a missing table (migration not applied
// yet), a broken site or a database hiccup must never take the app down with it.
// ---------------------------------------------------------------------------

import { createHmac } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { injectNavShim } from "./site-nav-shim";
import { configuredServiceRoleKey } from "@/lib/supabase-endpoint.server";

// Typed against the generated schema so every query is checked.
type Admin = SupabaseClient<Database>;

const APP_HOST_SUFFIX = "blackwhole.online";
/** Hosts that are the APP, never a tenant site. */
const RESERVED_SUBS = new Set([
  "www",
  "app",
  "api",
  "admin",
  "auth",
  "docs",
  "blog",
  "help",
  "status",
  "cdn",
  "assets",
  "static",
  "mail",
  "smtp",
  "ftp",
  "dev",
  "staging",
  "test",
]);

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".pdf": "application/pdf",
};

export function extOf(path: string): string {
  const i = path.lastIndexOf(".");
  return i === -1 ? "" : path.slice(i).toLowerCase();
}

export function contentTypeFor(path: string): string {
  return MIME[extOf(path)] ?? "application/octet-stream";
}

/** Trim, collapse duplicate slashes, drop any traversal. */
export function normalizeSitePath(input: string): string {
  let p = (input || "/").split("?")[0].split("#")[0];
  p = decodeURIComponent(p);
  p = p.replace(/\\/g, "/").replace(/\/+/g, "/");
  const parts: string[] = [];
  for (const seg of p.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      parts.pop();
      continue;
    }
    parts.push(seg);
  }
  return "/" + parts.join("/");
}

type SiteRecord = {
  id: string;
  name: string;
  slug: string;
  user_id: string;
  published: boolean;
  files: Record<string, string>;
  access: "public" | "unlisted" | "password";
  passwordHash: string | null;
  subdomain: string | null;
  customDomain: string | null;
};

let adminPromise: Promise<Admin> | null = null;
function admin(): Promise<Admin> {
  if (!adminPromise) {
    adminPromise = (async () => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      return supabaseAdmin as unknown as Admin;
    })();
  }
  return adminPromise;
}

// ---------------------------------------------------------------------------
// No in-memory site cache here — deliberately.
//
// Round 4 (2026-12-08) added one (site record + slug → id, 60 s TTL) and
// it did not move TTFB at all: Worker isolates are NOT reused across
// requests in this deployment (the `x-deployment-id` header changes on
// every request, and repeat requests never got faster), so the cache was
// always cold — and it would have been a second stale layer defeating
// the edge-cache purge. The caching layer is the Cloudflare Cache API
// in site-edge-cache.server.ts, which survives across isolates. This file
// therefore always reads fresh from the database on a miss; the cold
// path is kept cheap instead (preloaded project row, configs + file tree
// fetched in parallel).
// ---------------------------------------------------------------------------

async function configMap(db: Admin, projectId: string): Promise<Record<string, string>> {
  try {
    const { data } = await db
      .from("project_configs")
      .select("key, value")
      .eq("project_id", projectId);
    const out: Record<string, string> = {};
    for (const row of (data ?? []) as Array<{ key: string; value: string | null }>) {
      if (row.key && row.value != null) out[row.key.toUpperCase()] = row.value;
    }
    return out;
  } catch {
    return {};
  }
}

/** Pure version of configMap for rows already fetched (embedded query). */
function configMapFromRows(
  rows: Array<{ key: string; value: string | null }>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of rows ?? []) {
    if (row.key && row.value != null) out[row.key.toUpperCase()] = row.value;
  }
  return out;
}

/** Pure version of the site_files → files map for rows already fetched. */
function filesMapFromRows(
  rows: Array<{ path: string; content: string | null }>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of rows ?? []) {
    out[normalizeSitePath(row.path)] = row.content ?? "";
  }
  return out;
}

type ProjectRow = {
  id: string;
  name: string | null;
  slug: string | null;
  user_id: string;
  published: boolean;
};

/** Build the served record from a project row, its configs and its files. Null when there is nothing to serve. */
function siteRecordFromParts(
  project: ProjectRow,
  cfg: Record<string, string>,
  files: Record<string, string>,
): SiteRecord | null {
  if (Object.keys(files).length === 0) return null;
  const accessRaw = (cfg.ACCESS ?? "public").toLowerCase();
  const access = accessRaw === "password" || accessRaw === "unlisted" ? accessRaw : "public";
  return {
    id: String(project.id),
    name: project.name ?? "Untitled site",
    slug: String(project.slug ?? project.id),
    user_id: String(project.user_id),
    published: Boolean(project.published),
    files,
    access,
    passwordHash: cfg.PASSWORD_HASH ?? null,
    subdomain: cfg.SUBDOMAIN ?? null,
    customDomain: cfg.CUSTOM_DOMAIN ?? null,
  };
}

/**
 * Legacy single-document fallback: a project with no files in site_files
 * may still have its old published_html / preview_html on the project row.
 * Only a published project may fall back to its legacy document.
 */
async function legacyIndexHtml(db: Admin, projectId: string, published: boolean): Promise<string> {
  if (!published) return "";
  const { data: legacy } = await db
    .from("projects")
    .select("published_html, preview_html")
    .eq("id", projectId)
    .maybeSingle();
  return (legacy?.published_html || legacy?.preview_html) ?? "";
}

/**
 * Load a site by slug in ONE database round-trip (round 7, 2026-12-08).
 *
 * Measured, 2026-12-08: DB execution is NOT the cost — EXPLAIN ANALYZE
 * on the live database shows the slug lookup at 0.148 ms and the whole
 * file-tree fetch at 0.222 ms (both index scans; tables are tiny and
 * fully indexed). The cost is the transport: every PostgREST round-trip
 * from a cold Worker isolate costs ~0.7–1.5 s (TLS + connection setup,
 * highly variable — identical URLs measured 1.09 s to 6.4 s), and the
 * old path paid TWO sequential round-trips per page (slug lookup, then
 * configs + file tree in parallel). Payload size does not matter: a
 * 7-file site costs the same as a 15-file site. So the fix is fewer
 * round-trips, not smaller ones. The FKs exist
 * (site_files.project_id → projects.id,
 * project_configs.project_id → projects.id), so one embedded PostgREST
 * select returns the project row, its configs and its whole file tree
 * in a single request. Expected saving: one round-trip, roughly
 * 0.7–1.5 s off a typical ~3.8 s TTFB, and half the variance. That is
 * still not the ~0.9 s no-DB floor — reaching that needs zero DB
 * round-trips in the hot path (e.g. serving from Storage), which is a
 * bigger change with its own unknowns, not attempted here.
 */
export async function loadSiteBySlug(slug: string): Promise<SiteRecord | null> {
  const db = await admin();
  const { data: row } = await db
    .from("projects")
    .select(
      "id, name, slug, user_id, published, project_configs(key, value), site_files(path, content)",
    )
    .ilike("slug", slug)
    .maybeSingle();
  if (!row?.id) return null;
  const project = row as unknown as ProjectRow;
  const cfg = configMapFromRows(
    (row as unknown as { project_configs?: Array<{ key: string; value: string | null }> })
      .project_configs ?? [],
  );
  const files = filesMapFromRows(
    (row as unknown as { site_files?: Array<{ path: string; content: string | null }> })
      .site_files ?? [],
  );
  if (Object.keys(files).length === 0) {
    const html = await legacyIndexHtml(db, String(row.id), Boolean(project.published));
    if (html) files["/index.html"] = html;
  }
  return siteRecordFromParts(project, cfg, files);
}

/**
 * Resolve the site for a request: by tenant host, by claimed subdomain, or by
 * slug. Returns null when nothing claims this address.
 */
export async function resolveSite(ref: {
  host?: string | null;
  slug?: string | null;
}): Promise<SiteRecord | null> {
  const db = await admin();
  const host = (ref.host ?? "").toLowerCase().split(":")[0];
  const wwwBase = `www.${APP_HOST_SUFFIX}`;

  // 1. A custom domain or a tenant subdomain.
  let sub: string | null = ref.slug ?? null;
  if (!sub && host && host !== APP_HOST_SUFFIX && host !== wwwBase) {
    if (host.endsWith(`.${APP_HOST_SUFFIX}`)) {
      const candidate = host.slice(0, -(APP_HOST_SUFFIX.length + 1));
      if (candidate && !candidate.includes(".") && !RESERVED_SUBS.has(candidate)) sub = candidate;
    } else {
      // Fully custom domain: look it up directly.
      const { data: custom } = await db
        .from("project_configs")
        .select("project_id")
        .eq("key", "CUSTOM_DOMAIN")
        .eq("value", host)
        .maybeSingle();
      if (custom?.project_id) return loadSite(custom.project_id);
    }
  }
  if (!sub) return null;

  // 2. Slug, or a SUBDOMAIN claim that has not been renamed since.
  // Single-query load (round 7): the old path ran the slug lookup and
  // then loadSite's configs + file tree — two sequential round-trips per
  // request. loadSiteBySlug fetches the whole record in one embedded
  // select instead (see its comment for the measurements).
  const site = await loadSiteBySlug(sub);
  if (site) return site;
  try {
    const { data: bySub } = await db
      .from("project_configs")
      .select("project_id")
      .eq("key", "SUBDOMAIN")
      .ilike("value", sub)
      .maybeSingle();
    if (bySub?.project_id) {
      return loadSite(String(bySub.project_id));
    }
  } catch {
    /* configs table unavailable */
  }
  return null;
}

export async function loadSite(
  projectId: string,
  preloaded?: {
    id: string;
    name: string | null;
    slug: string | null;
    user_id: string;
    published: boolean;
  } | null,
): Promise<SiteRecord | null> {
  const db = await admin();
  const project =
    preloaded ??
    (
      await db
        .from("projects")
        .select("id, name, slug, user_id, published")
        .eq("id", projectId)
        .maybeSingle()
    ).data;
  if (!project) return null;

  // Configs and the file tree are independent reads: run them together
  // instead of one after the other (they were sequential before).
  const [cfg, fileRows] = await Promise.all([
    configMap(db, projectId),
    (async () => {
      try {
        const { data: rows } = await db
          .from("site_files")
          .select("path, content")
          .eq("project_id", projectId);
        return (rows ?? []) as Array<{ path: string; content: string }>;
      } catch {
        return [] as Array<{ path: string; content: string }>;
      }
    })(),
  ]);

  const files = filesMapFromRows(fileRows);

  // Migration in progress: fall back to the legacy single-document publish so
  // every already-published site keeps working.
  if (Object.keys(files).length === 0) {
    const html = await legacyIndexHtml(db, projectId, Boolean(project.published));
    if (html) files["/index.html"] = html;
  }
  return siteRecordFromParts(project as ProjectRow, cfg, files);
}

/**
 * Candidate file paths for a URL path, in resolution order. Flat files win
 * (an existing /tutors.html beats /pages/tutors.html), then directory
 * indexes, then the organised layout: pages live under pages/ (see
 * PREMIUM_BUILD_RULES in agent-brain.server.ts), so /tutors also resolves
 * to /pages/tutors.html and /guide/intro to /pages/guide/intro.html.
 * Shared by pickFile (serving) and resolveSiteFile (link checking and
 * rewriting) so both agree on what a URL means.
 */
export function fileCandidates(rawPath: string): string[] {
  const path = normalizeSitePath(rawPath);
  const clean = path === "/" ? "" : path;
  const noSlash = clean.replace(/\/$/, "");
  if (clean === "") return ["/index.html"];
  // The extensionless stem, so a ".html" lookup also finds the file under
  // pages/ (e.g. /tutors.html -> /pages/tutors.html, not
  // /pages/tutors.html.html).
  const stem = clean.replace(/\.(html?|htm)$/i, "");
  const candidates: string[] = [];
  if (extOf(clean)) candidates.push(clean);
  candidates.push(
    `${noSlash}.html`,
    `${noSlash}/index.html`,
    `${clean}index.html`,
    clean,
    `/pages${stem}.html`,
    `/pages${stem}/index.html`,
  );
  return candidates;
}

/** Directory-ish resolution: /about → about.html, about/index.html, /about/, pages/about.html. */
export function pickFile(files: Record<string, string>, rawPath: string): string | null {
  for (const c of fileCandidates(rawPath)) {
    const hit = files[c] ?? files[c.toLowerCase()];
    if (typeof hit === "string") return hit;
  }
  return null;
}

export type ResolvedSiteLink = { file: string; query: string; hash: string };

function isExternalOrSpecialLink(raw: string): boolean {
  if (!raw) return true;
  // Absolute URL with a scheme (http:, https:, data:, mailto:, tel:,
  // javascript:), protocol-relative (//host/...) or fragment-only.
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return true;
  if (raw.startsWith("//") || raw.startsWith("#")) return true;
  return false;
}

/**
 * Resolve a link found in a site page to the file it points at.
 * currentFile is the page the link lives on ("/index.html",
 * "/pages/tutors.html"). Returns null for links that must not be
 * rewritten (external URLs, fragments, data:/mailto:/javascript:, empty)
 * and for links with no file in the set. The query string and fragment
 * are preserved — a subject filter (tutors.html?subject=Mathematics)
 * keeps working on the clean URL.
 */
export function resolveSiteFile(
  files: Record<string, string>,
  currentFile: string,
  href: string,
): ResolvedSiteLink | null {
  const raw = (href ?? "").trim();
  if (isExternalOrSpecialLink(raw)) return null;
  let rest = raw;
  let hash = "";
  const hashIndex = rest.indexOf("#");
  if (hashIndex >= 0) {
    hash = rest.slice(hashIndex);
    rest = rest.slice(0, hashIndex);
  }
  let query = "";
  const queryIndex = rest.indexOf("?");
  if (queryIndex >= 0) {
    query = rest.slice(queryIndex);
    rest = rest.slice(0, queryIndex);
  }
  if (!rest) return null;
  const dir = currentFile.slice(0, currentFile.lastIndexOf("/") + 1);
  const target = rest.startsWith("/") ? rest : normalizeSitePath(`${dir}${rest}`);
  for (const c of fileCandidates(target)) {
    const hit = files[c] ?? files[c.toLowerCase()];
    if (typeof hit === "string") {
      const file =
        Object.keys(files).find((p) => p === c || p.toLowerCase() === c.toLowerCase()) ?? c;
      return { file, query, hash };
    }
  }
  return null;
}

/**
 * The clean route a file is served at: /index.html → "/", /tutors.html →
 * "/tutors", /pages/tutors.html → "/tutors", /pages/guide/intro.html →
 * "/guide/intro". Non-HTML files and the 404 page have no route (null).
 * This is what the address bar shows — a route name, never a file name.
 */
export function canonicalRouteFor(filePath: string): string | null {
  const path = normalizeSitePath(filePath);
  if (!/\.html?$/i.test(path)) return null;
  const route = path.replace(/^\/pages\//, "/").replace(/\.html?$/i, "");
  if (route === "/index" || route === "") return "/";
  if (route === "/404") return null;
  return route;
}

/**
 * Rewrite the document so the SAME file works on a subdomain and under a path
 * prefix. Root-relative asset links, page links and form actions are prefixed
 * with the site base; the form endpoint is pointed at the platform handler so a
 * contact form actually delivers instead of silently reloading the page.
 */
export function prepareHtml(
  html: string,
  opts: {
    base: string;
    slug: string;
    filePath: string;
    isPasswordGate?: boolean;
    siteName?: string;
    /**
     * The site's file set (paths → content, or just paths). When given,
     * page links are rewritten to clean routes and relative asset URLs
     * are resolved against the page's file directory — see below. The
     * request handler always passes it; without it the old behaviour
     * (root-relative prefixing only) applies.
     */
    files?: Record<string, string> | string[];
  },
): string {
  let out = html;
  if (!opts.isPasswordGate) {
    // Forms the agent marks with data-bw-form post to the platform.
    out = out.replace(/<form\b([^>]*)>/gi, (match, attrs: string) => {
      if (!/data-bw-form/i.test(attrs)) return match;
      const nameMatch = /data-bw-form\s*=\s*["']?([^"'\s>]+)/i.exec(attrs);
      const formName = nameMatch ? nameMatch[1] : "contact";
      const cleaned = attrs.replace(/\saction\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
      return `<form data-bw-form="${formName}" action="${opts.base}__bw/submit?form=${encodeURIComponent(
        formName,
      )}" method="post"${cleaned}>`;
    });
  }

  if (opts.files && !opts.isPasswordGate) {
    const fileMap: Record<string, string> = Array.isArray(opts.files)
      ? Object.fromEntries(opts.files.map((p) => [p, ""]))
      : opts.files;
    const baseNoSlash = opts.base.replace(/\/$/, "");
    // 1. Page links become clean routes: href="tutors.html" (or
    // "pages/tutors.html", "/tutors.html") in any page → href="<base>tutors",
    // so the address bar shows the route name, never a file name. Query
    // strings and fragments survive (tutors.html?subject=Mathematics →
    // /tutors?subject=Mathematics). Links to files outside the set, and
    // links to assets, are left for the passes below.
    out = out.replace(/<a\b([^>]*)>/gi, (match, attrs: string) => {
      const hrefMatch = /(\shref\s*=\s*)(["'])([^"']*)\2/i.exec(attrs);
      if (!hrefMatch) return match;
      const resolved = resolveSiteFile(fileMap, opts.filePath, hrefMatch[3] ?? "");
      if (!resolved) return match;
      const route = canonicalRouteFor(resolved.file);
      if (!route) return match;
      const clean = route === "/" ? opts.base : `${baseNoSlash}${route}`;
      const next = `${clean}${resolved.query}${resolved.hash}`;
      return match.replace(hrefMatch[0], `${hrefMatch[1]}${hrefMatch[2]}${next}${hrefMatch[2]}`);
    });
    // 2. Relative asset URLs resolve against the PAGE's file directory, not
    // the clean URL the page is served at: a page at /guide/intro has its
    // files under pages/guide/, so a relative "css/styles.css" would
    // otherwise resolve to /guide/css/styles.css and 404. Rewrite them to
    // base-absolute file paths. <a> links are excluded — they were cleaned
    // above, and a relative <a> pointing at no file is a broken link the
    // publish check refuses to ship.
    const ASSET_TAGS = "(?:link|img|script|source|video|audio|iframe|embed|track|input)";
    out = out.replace(
      new RegExp(`<(${ASSET_TAGS})\\b([^>]*)>`, "gi"),
      (tagMatch, tagName: string, attrs: string) => {
        const rewritten = attrs.replace(
          /(\s(?:href|src|poster|data-src)=)(["'])([^"']*)\2/gi,
          (m, prefix: string, quote: string, value: string) => {
            if (
              !value ||
              value.startsWith("/") ||
              value.startsWith("#") ||
              value.startsWith("//") ||
              /^[a-z][a-z0-9+.-]*:/i.test(value)
            )
              return m;
            const resolved = resolveSiteFile(fileMap, opts.filePath, value);
            if (!resolved) return m;
            return `${prefix}${quote}${baseNoSlash}${resolved.file}${resolved.query}${resolved.hash}${quote}`;
          },
        );
        return `<${tagName}${rewritten}>`;
      },
    );
  }

  // Prefix root-relative URLs. Skip protocol-relative, hashes, data:, and the
  // platform handler we just wrote (it already carries the base).
  const isInternal = (url: string) =>
    url.startsWith("/") && !url.startsWith("//") && !url.startsWith(opts.base);
  out = out.replace(
    /(\s(?:href|src|poster|data-src|action)=)(["'])(\/[^"']*)\2/gi,
    (m, attr: string, quote: string, url: string) =>
      isInternal(url) ? `${attr}${quote}${opts.base.replace(/\/$/, "")}${url}${quote}` : m,
  );
  // srcset needs each candidate rewritten: root-relative as before, plus
  // relative ones resolved against the page's file directory (same reason
  // as the asset pass above) when the file set is known.
  out = out.replace(
    /(\ssrcset=)(["'])([^"']+)\2/gi,
    (m, attr: string, quote: string, list: string) => {
      const rewritten = list
        .split(",")
        .map((part) => {
          const [url, ...rest] = part.trim().split(/\s+/);
          if (!url) return part;
          let next = url;
          if (isInternal(url)) {
            next = `${opts.base.replace(/\/$/, "")}${url}`;
          } else if (
            opts.files &&
            !opts.isPasswordGate &&
            !url.startsWith("#") &&
            !url.startsWith("//") &&
            !/^[a-z][a-z0-9+.-]*:/i.test(url)
          ) {
            const fileMap: Record<string, string> = Array.isArray(opts.files)
              ? Object.fromEntries(opts.files.map((p) => [p, ""]))
              : opts.files;
            const resolved = resolveSiteFile(fileMap, opts.filePath, url);
            if (resolved) {
              next = `${opts.base.replace(/\/$/, "")}${resolved.file}${resolved.query}${resolved.hash}`;
            }
          }
          return [next, ...rest].join(" ");
        })
        .join(", ");
      return `${attr}${quote}${rewritten}${quote}`;
    },
  );

  // The URL the browser actually has, so the agent's JS can build absolute links.
  const baseTag = `<base data-bw-base="${opts.base}" data-bw-slug="${opts.slug}" data-bw-file="${opts.filePath}">`;
  out = out.includes("</head>") ? out.replace("</head>", `${baseTag}</head>`) : `${baseTag}${out}`;

  if (!opts.isPasswordGate && !/data-bw-runtime/.test(out)) {
    out = out.replace(
      "</body>",
      `<script data-bw-runtime>
(function(){
  var form = document.querySelector('form[data-bw-form]');
  if (!form) return;
  form.addEventListener('submit', function(e){
    e.preventDefault();
    var btn = form.querySelector('[type=submit], button:not([type])');
    var label = btn ? btn.innerHTML : null;
    if (btn) { btn.disabled = true; btn.innerHTML = 'Sending…'; }
    var body = new FormData(form);
    fetch(form.action, { method: 'POST', body: body, headers: { 'accept': 'application/json' } })
      .then(function(r){ return r.json().catch(function(){ return { ok: r.ok }; }); })
      .then(function(res){
        if (res && res.ok) {
          form.reset();
          var note = document.createElement('p');
          note.setAttribute('role','status');
          note.textContent = form.getAttribute('data-bw-success') || 'Thanks — your message has been sent.';
          note.style.cssText = 'margin:12px 0 0;font:inherit;opacity:.9';
          form.appendChild(note);
          if (btn) btn.innerHTML = 'Sent';
        } else {
          if (btn) { btn.disabled = false; btn.innerHTML = label; }
          alert('Sorry, that did not send. Please try again.');
        }
      })
      .catch(function(){
        if (btn) { btn.disabled = false; btn.innerHTML = label; }
        alert('Sorry, that did not send. Please try again.');
      });
  });
})();
</script></body>`,
    );
  }

  // Client-side navigation: clicking a link inside the site swaps the page
  // without a full reload (see site-nav-shim.ts). Every served page except
  // the password gate gets it — the gate has no navigation of its own.
  if (!opts.isPasswordGate) {
    out = injectNavShim(out, opts.base);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Access control
// ---------------------------------------------------------------------------

function gateCookieName(slug: string): string {
  return `bw_site_${slug.replace(/[^a-z0-9_-]/gi, "").slice(0, 40)}`;
}

function gateToken(slug: string, hash: string): string {
  // Keyed HMAC: the cookie cannot be computed without a server-only secret.
  // Derived from the stored password hash, so changing the password
  // invalidates old cookies.
  const secret = process.env["SITE_GATE_SECRET"] || configuredServiceRoleKey();
  if (!secret) throw new Error("Site access is not configured.");
  return createHmac("sha256", secret).update(`site-gate::${slug}::${hash}`).digest("base64url");
}

export function siteCookieValue(slug: string, hash: string): string {
  return gateToken(slug, hash);
}

export function hasSiteAccess(
  request: Request,
  site: Pick<SiteRecord, "slug" | "access" | "passwordHash">,
): boolean {
  if (site.access !== "password" || !site.passwordHash) return true;
  const cookie = request.headers.get("cookie") ?? "";
  const name = gateCookieName(site.slug);
  const match = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(cookie);
  return Boolean(match && match[1] === gateToken(site.slug, site.passwordHash));
}

export function passwordGateHtml(site: SiteRecord, base: string, error?: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${escapeHtml(site.name)} — password required</title>
<style>
  :root{color-scheme:light dark}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0c;color:#f5f2ec;
       font:16px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:24px}
  main{width:100%;max-width:380px;background:#151517;border:1px solid #2a2a2e;border-radius:18px;padding:28px}
  h1{margin:0 0 6px;font-size:20px;letter-spacing:-0.01em}
  p{margin:0 0 18px;color:#a1a1aa;font-size:14px}
  input{width:100%;padding:12px 14px;border-radius:11px;border:1px solid #333;background:#0f0f10;color:inherit;font:inherit}
  button{margin-top:12px;width:100%;padding:12px 14px;border-radius:11px;border:0;background:#f5f2ec;color:#111;
         font:600 15px/1 inherit;cursor:pointer}
  .err{margin-top:12px;color:#fca5a5;font-size:13px}
</style></head><body>
<main>
  <h1>${escapeHtml(site.name)}</h1>
  <p>This site is private. Enter the password to continue.</p>
  <form method="post" action="${base}__bw/unlock">
    <input type="password" name="password" autocomplete="current-password" placeholder="Password" required autofocus>
    <button type="submit">Open site</button>
    ${error ? `<div class="err">${escapeHtml(error)}</div>` : ""}
  </form>
</main></body></html>`;
}

export function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );
}

export function notFoundHtml(siteName: string, base: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Page not found — ${escapeHtml(siteName)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0c;color:#f5f2ec;
font:16px/1.6 ui-sans-serif,system-ui,sans-serif;padding:24px;text-align:center}a{color:#f5f2ec}</style>
</head><body><main><h1 style="font-size:22px;margin:0 0 8px">Page not found</h1>
<p style="color:#a1a1aa;margin:0 0 18px">That page does not exist on this site.</p>
<a href="${base}">Back to the homepage</a></main></body></html>`;
}

// ---------------------------------------------------------------------------
// Password gate hashing
//
// Runs on the edge, so Web Crypto only. A per-site random salt is stored with
// the hash; comparing is constant-ish time on the digest.
// ---------------------------------------------------------------------------

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return toHex(new Uint8Array(digest));
}

export async function hashSitePassword(password: string): Promise<string> {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(12)));
  const hash = await sha256(`${salt}:${password}`);
  return `v1:${salt}:${hash}`;
}

export async function verifySitePassword(
  password: string,
  stored: string | null,
): Promise<boolean> {
  if (!stored) return true;
  const [version, salt, hash] = stored.split(":");
  if (version !== "v1" || !salt || !hash) return false;
  const candidate = await sha256(`${salt}:${password}`);
  if (candidate.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ hash.charCodeAt(i);
  }
  return diff === 0;
}

// ---------------------------------------------------------------------------
// Recordings + submissions
// ---------------------------------------------------------------------------

export async function recordSubmission(
  site: SiteRecord,
  formName: string,
  payload: Record<string, unknown>,
  request: Request,
): Promise<{ ok: boolean }> {
  try {
    const db = await admin();
    await db.from("site_submissions").insert({
      project_id: site.id,
      form_path: request.headers.get("referer") ?? "/",
      form_name: formName,
      payload: payload as { [key: string]: Json | undefined },
      visitor_ip:
        request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? null,
      user_agent: request.headers.get("user-agent") ?? null,
    });
    return { ok: true };
  } catch (error) {
    console.error("[site-platform] submission failed", error);
    return { ok: false };
  }
}

// ---------------------------------------------------------------------------
// Link + button verification
//
// The complaint that started this: sites that LOOK finished but whose buttons
// do nothing. Every href/action in a built site is checked here; the agent must
// fix the report before the site is published.
// ---------------------------------------------------------------------------

export type LinkIssue = { file: string; target: string; reason: string };

export function verifySiteLinks(files: Record<string, string>): LinkIssue[] {
  const issues: LinkIssue[] = [];
  const htmlPaths = Object.keys(files).filter((p) => /\.html?$/i.test(p));

  for (const file of htmlPaths) {
    const html = files[file] ?? "";
    const attrRe = /\s(href|action)\s*=\s*(["'])(.*?)\2/gi;
    let m: RegExpExecArray | null;
    while ((m = attrRe.exec(html))) {
      const target = (m[3] ?? "").trim();
      if (!target) {
        issues.push({ file, target: "(empty)", reason: "empty link" });
        continue;
      }
      if (/^(#|mailto:|tel:|sms:|data:|blob:)/i.test(target)) {
        if (target === "#") issues.push({ file, target, reason: "bare # does nothing" });
        if (target.startsWith("#") && target.length > 1) {
          const id = target.slice(1);
          const hasAnchor =
            new RegExp(`id\\s*=\\s*["']${escapeRegExp(id)}["']`, "i").test(html) ||
            new RegExp(`name\\s*=\\s*["']${escapeRegExp(id)}["']`, "i").test(html);
          const otherHasAnchor = htmlPaths.some(
            (p) =>
              p !== file &&
              new RegExp(`id\\s*=\\s*["']${escapeRegExp(id)}["']`, "i").test(files[p] ?? ""),
          );
          if (!hasAnchor && !otherHasAnchor) {
            issues.push({ file, target, reason: "anchor target does not exist" });
          }
        }
        continue;
      }
      if (/^(https?:)?\/\//i.test(target)) continue;
      const attr = (m[1] ?? "href").toLowerCase();
      // Root-relative page links are verified against the site root (a clean
      // "/tutors" must resolve to a file, exactly like "tutors.html"). Form
      // actions are exempt: data-bw-form actions are rewritten to the
      // platform submit handler at serve time, so their written value
      // ("/thanks") is never a real address.
      if (target.startsWith("/")) {
        if (attr === "action") continue;
      }
      // Resolve against the file's directory: "tutors", "tutors.html" and
      // "pages/tutors.html" all count when the file exists, flat or under
      // pages/ (see resolveSiteFile).
      if (!resolveSiteFile(files, file, target)) {
        issues.push({ file, target, reason: "link points at a page that does not exist" });
      }
    }

    // Buttons that were styled as links but wired to nothing.
    const btnRe = /<button\b([^>]*)>/gi;
    while ((m = btnRe.exec(html))) {
      const attrs = m[1] ?? "";
      const hasClick = /onclick\s*=/i.test(attrs);
      const inForm = /type\s*=\s*["']?submit/i.test(attrs);
      const hasData = /data-bw-form/i.test(html.slice(Math.max(0, m.index - 400), m.index));
      if (!hasClick && !inForm && !hasData) {
        // A button with no handler and no form is a dead control unless the page
        // wires it up through an id the script targets.
        const idMatch = /id\s*=\s*["']([^"']+)["']/i.exec(attrs);
        const id = idMatch?.[1];
        const wired = id
          ? new RegExp(
              `(getElementById\\(\\s*["']${escapeRegExp(id)}["']|querySelector\\([^)]*#${escapeRegExp(id)})`,
              "i",
            ).test(html)
          : false;
        if (!wired) {
          issues.push({
            file,
            target: `<button${id ? ` #${id}` : ""}>`,
            reason: "button has no action",
          });
        }
      }
    }
  }
  return issues.slice(0, 60);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ---------------------------------------------------------------------------
// publishFromFiles — the one path both the console and the agent use.
//
// It refuses to ship a site whose own links and buttons go nowhere. That check
// is the whole promise of a published site here: a visitor never lands on a
// button that does nothing. Version history is written first so a bad publish
// can always be rolled back.
// ---------------------------------------------------------------------------
/** Slugify a site name into a URL-safe subdomain piece. */
function slugifySiteName(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "site"
  );
}

export async function publishFromFiles(input: {
  projectId: string;
  userId: string;
  subdomain?: string;
}): Promise<{
  ok: boolean;
  url?: string;
  fallback_url?: string;
  issues?: LinkIssue[];
  error?: string;
}> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as { from: (t: string) => any };

  const { data: project } = await db
    .from("projects")
    .select("id, name, slug, user_id, preview_html, published")
    .eq("id", input.projectId)
    .eq("user_id", input.userId)
    .maybeSingle();
  if (!project) return { ok: false, error: "Project not found." };

  const { data: rows } = await db
    .from("site_files")
    .select("path, content")
    .eq("project_id", input.projectId);

  const files: Record<string, string> = Object.fromEntries(
    (rows ?? []).map((r: { path: string; content: string }) => [r.path, r.content]),
  );

  // A project built before file publishing only has a merged document.
  if (Object.keys(files).length === 0 && project.preview_html) {
    files["/index.html"] = project.preview_html;
  }
  if (!files["/index.html"]) {
    return { ok: false, error: "The site has no /index.html yet." };
  }

  const issues = verifySiteLinks(files);
  if (issues.length > 0) {
    return {
      ok: false,
      issues,
      error: `${issues.length} link${issues.length === 1 ? "" : "s"} go nowhere. Fix them and publish again.`,
    };
  }

  // Slug stability (same rule as the dashboard's publishProject): a project
  // that already has a working slug keeps its address forever — a republish
  // never moves the live URL, whatever subdomain is passed this time. Only
  // a first publish mints one: from the requested subdomain, else the
  // project name — slugified (the old code kept raw spaces and capitals, so
  // a fresh "New Project" published as the invalid address "New Project"),
  // never a reserved subdomain (app / www / api never resolve), and unique
  // across projects (a random suffix on clash — every fresh project used to
  // be named "New Project", so they all collided on one address and the
  // second one 404d). A stored slug that could never have worked (spaces,
  // capitals, reserved) is re-minted instead of kept.
  const existingSlug =
    typeof project.slug === "string" &&
    /^[a-z0-9][a-z0-9-]*$/.test(project.slug) &&
    !RESERVED_SUBS.has(project.slug)
      ? project.slug
      : null;
  let slug = existingSlug;
  let mintedFromSubdomain = false;
  if (!slug) {
    const base = slugifySiteName(input.subdomain || project.name || "site");
    if (RESERVED_SUBS.has(base)) {
      return { ok: false, error: `The address "${base}" is reserved — pick another name.` };
    }
    slug = base;
    let attempt = 0;
    while (attempt < 20) {
      const { data: clash } = await db
        .from("projects")
        .select("id")
        .eq("slug", slug)
        .neq("id", input.projectId)
        .maybeSingle();
      const { data: subClash } = await db
        .from("project_configs")
        .select("project_id")
        .eq("key", "SUBDOMAIN")
        .ilike("value", slug)
        .neq("project_id", input.projectId)
        .maybeSingle();
      if (!clash && !subClash) break;
      attempt += 1;
      slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
    }
    mintedFromSubdomain = Boolean(input.subdomain);
  }

  await db.from("site_versions").insert({
    project_id: input.projectId,
    user_id: input.userId,
    files,
    slug,
  });

  const { error: upErr } = await db
    .from("projects")
    .update({
      published: true,
      slug,
      status: "built",
      published_html: files["/index.html"],
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.projectId);
  if (upErr) return { ok: false, error: upErr.message };
  const { recordPublish } = await import("./publish-log.server");
  await recordPublish(input.projectId, input.userId);

  if (mintedFromSubdomain) {
    await db.from("project_configs").upsert(
      {
        project_id: input.projectId,
        user_id: input.userId,
        key: "SUBDOMAIN",
        value: slug,
      },
      { onConflict: "project_id,key" },
    );
  }

  // url is the site's real address. fallback_url is the same site served
  // from inside the app (/p/ shows the published homepage) — it needs no
  // wildcard DNS, so it is the link to share if the subdomain does not
  // open for the user.
  return {
    ok: true,
    url: `https://${slug}.blackwhole.online`,
    fallback_url: `https://blackwhole.online/p/${slug}`,
  };
}
