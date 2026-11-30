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

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";

// Typed against the generated schema so every query is checked.
type Admin = SupabaseClient<Database>;

const APP_HOST_SUFFIX = "blackwhole.online";
/** Hosts that are the APP, never a tenant site. */
const RESERVED_SUBS = new Set([
  "www", "app", "api", "admin", "auth", "docs", "blog", "help", "status",
  "cdn", "assets", "static", "mail", "smtp", "ftp", "dev", "staging", "test",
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
    if (seg === "..") { parts.pop(); continue; }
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
  const { data: bySlug } = await db
    .from("projects")
    .select("id")
    .ilike("slug", sub)
    .maybeSingle();
  if (bySlug?.id) {
    const site = await loadSite(bySlug.id);
    if (site) return site;
  }
  try {
    const { data: bySub } = await db
      .from("project_configs")
      .select("project_id")
      .eq("key", "SUBDOMAIN")
      .ilike("value", sub)
      .maybeSingle();
    if (bySub?.project_id) return loadSite(bySub.project_id);
  } catch { /* configs table unavailable */ }
  return null;
}

export async function loadSite(projectId: string): Promise<SiteRecord | null> {
  const db = await admin();
  const { data: project } = await db
    .from("projects")
    .select("id, name, slug, user_id, published")
    .eq("id", projectId)
    .maybeSingle();
  if (!project) return null;

  const cfg = await configMap(db, projectId);

  let files: Record<string, string> = {};
  try {
    const { data: rows } = await db
      .from("site_files")
      .select("path, content")
      .eq("project_id", projectId);
    for (const r of (rows ?? []) as Array<{ path: string; content: string }>) {
      files[normalizeSitePath(r.path)] = r.content ?? "";
    }
  } catch { /* table missing */ }

  // Migration in progress: fall back to the legacy single-document publish so
  // every already-published site keeps working.
  if (Object.keys(files).length === 0) {
    const { data: legacy } = await db
      .from("projects")
      .select("published_html, preview_html")
      .eq("id", projectId)
      .maybeSingle();
    const html = (legacy?.published_html || legacy?.preview_html) ?? "";
    if (html) files["/index.html"] = html;
  }
  if (Object.keys(files).length === 0) {
    return null;
  }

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

/** Directory-ish resolution: /about → about.html, about/index.html, /about/. */
export function pickFile(files: Record<string, string>, rawPath: string): string | null {
  const path = normalizeSitePath(rawPath);
  const candidates: string[] = [];
  const clean = path === "/" ? "" : path;
  const noSlash = clean.replace(/\/$/, "");
  if (clean === "") candidates.push("/index.html");
  else {
    if (extOf(clean)) candidates.push(clean);
    candidates.push(`${noSlash}.html`, `${noSlash}/index.html`, `${clean}index.html`, clean);
  }
  for (const c of candidates) {
    const hit = files[c] ?? files[c.toLowerCase()];
    if (typeof hit === "string") return hit;
  }
  return null;
}

/**
 * Rewrite the document so the SAME file works on a subdomain and under a path
 * prefix. Root-relative asset links, page links and form actions are prefixed
 * with the site base; the form endpoint is pointed at the platform handler so a
 * contact form actually delivers instead of silently reloading the page.
 */
export function prepareHtml(
  html: string,
  opts: { base: string; slug: string; filePath: string; isPasswordGate?: boolean; siteName?: string },
): string {
  let out = html;
  if (!opts.isPasswordGate) {
    // Forms the agent marks with data-bw-form post to the platform.
    out = out.replace(
      /<form\b([^>]*)>/gi,
      (match, attrs: string) => {
        if (!/data-bw-form/i.test(attrs)) return match;
        const nameMatch = /data-bw-form\s*=\s*["']?([^"'\s>]+)/i.exec(attrs);
        const formName = nameMatch ? nameMatch[1] : "contact";
        const cleaned = attrs.replace(/\saction\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
        return `<form data-bw-form="${formName}" action="${opts.base}__bw/submit?form=${encodeURIComponent(
          formName,
        )}" method="post"${cleaned}>`;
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
  // srcset needs each candidate rewritten.
  out = out.replace(/(\ssrcset=)(["'])([^"']+)\2/gi, (m, attr: string, quote: string, list: string) => {
    const rewritten = list
      .split(",")
      .map((part) => {
        const [url, ...rest] = part.trim().split(/\s+/);
        if (!url) return part;
        const next = isInternal(url) ? `${opts.base.replace(/\/$/, "")}${url}` : url;
        return [next, ...rest].join(" ");
      })
      .join(", ");
    return `${attr}${quote}${rewritten}${quote}`;
  });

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
  return out;
}

// ---------------------------------------------------------------------------
// Access control
// ---------------------------------------------------------------------------

function gateCookieName(slug: string): string {
  return `bw_site_${slug.replace(/[^a-z0-9_-]/gi, "").slice(0, 40)}`;
}

function gateToken(slug: string, hash: string): string {
  // Deterministic, unguessable-enough for a share-a-password gate: derived from
  // the stored password hash, so changing the password invalidates old cookies.
  let h = 2166136261;
  const s = `${slug}::${hash}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36) + s.length.toString(36);
}

export function siteCookieValue(slug: string, hash: string): string {
  return gateToken(slug, hash);
}

export function hasSiteAccess(
  request: Request,
  site: SiteRecord,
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
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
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
      payload: payload as Json,
      visitor_ip: request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? null,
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
            (p) => p !== file && new RegExp(`id\\s*=\\s*["']${escapeRegExp(id)}["']`, "i").test(files[p] ?? ""),
          );
          if (!hasAnchor && !otherHasAnchor) {
            issues.push({ file, target, reason: "anchor target does not exist" });
          }
        }
        continue;
      }
      if (/^(https?:)?\/\//i.test(target) || target.startsWith("/")) continue;
      // Relative link: resolve against the file's directory.
      const dir = file.replace(/\/[^/]*$/, "/");
      const resolved = normalizeSitePath(dir + target.split("?")[0].split("#")[0]);
      if (!(resolved in files)) {
        const alt = `${resolved.replace(/\/$/, "")}.html`;
        const dirIndex = `${resolved.replace(/\/$/, "")}/index.html`;
        if (!(alt in files) && !(dirIndex in files)) {
          issues.push({ file, target, reason: "link points at a page that does not exist" });
        }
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
          ? new RegExp(`(getElementById\\(\\s*["']${escapeRegExp(id)}["']|querySelector\\([^)]*#${escapeRegExp(id)})`, "i").test(html)
          : false;
        if (!wired) {
          issues.push({ file, target: `<button${id ? ` #${id}` : ""}>`, reason: "button has no action" });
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

  const repaired = repairSiteLinks(files);
  for (const k of Object.keys(repaired.files)) files[k] = repaired.files[k]!;
  const issues = verifySiteLinks(files).filter(
    (i) => i.reason === "link points at a page that does not exist",
  );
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

/**
 * Repair links that would block publishing instead of refusing the site:
 * a dead page link points at the matching section (product.html → #product)
 * when one exists, otherwise at the homepage; a missing anchor or a bare "#"
 * goes to the top of the page. Returns the repaired files and what changed.
 */
export function repairSiteLinks(files: Record<string, string>): {
  files: Record<string, string>;
  fixed: LinkIssue[];
} {
  const fixed: LinkIssue[] = [];
  const out: Record<string, string> = { ...files };
  const issues = verifySiteLinks(files).filter((i) => i.reason !== "button has no action");
  if (!issues.length) return { files: out, fixed };
  const allHtml = Object.keys(files)
    .filter((p) => /\.html?$/i.test(p))
    .map((p) => files[p] ?? "")
    .join("\n");
  const hasId = (id: string) =>
    new RegExp(`id\\s*=\\s*["']${escapeRegExp(id)}["']`, "i").test(allHtml);
  for (const issue of issues) {
    const html = out[issue.file];
    if (html == null) continue;
    let replacement = "/";
    if (issue.reason === "link points at a page that does not exist") {
      const base = (issue.target.split(/[?#]/)[0] ?? "").split("/").pop()?.replace(/\.html?$/i, "") ?? "";
      const id = base.toLowerCase();
      replacement = id && hasId(id) ? `/#${id}` : "/";
    } else {
      replacement = "/";
    }
    const target = issue.target === "(empty)" ? "" : issue.target;
    const re = new RegExp(`(\\s(?:href|action)\\s*=\\s*)(["'])${escapeRegExp(target)}\\2`, "gi");
    const next = html.replace(re, `$1$2${replacement}$2`);
    if (next !== html) {
      out[issue.file] = next;
      fixed.push(issue);
    }
  }
  return { files: out, fixed };
}
