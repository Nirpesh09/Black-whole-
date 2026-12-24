// Request-level glue for the site platform: decides whether a request belongs to
// a published site, and answers it completely (HTML, assets, form posts, password
// unlock) without touching the React app.
//
// ORIGIN ISOLATION (stored-XSS critical, traced 2026-12-13): a published
// site's files are attacker-controlled HTML/JS. They are served ONLY on the
// site's own origin (its <name>.blackwhole.online subdomain or custom
// domain). The /p/<slug>/ and /s/<slug>/ path aliases live on the APP
// origin, where the signed-in session sits in localStorage — serving user
// HTML there let any published site run script as blackwhole.online in a
// visitor's browser and exfiltrate that session. Path-alias GET/HEAD now
// 301-redirects to the subdomain address; only the platform's own POST
// endpoints (form submit, password unlock — JSON or platform-generated,
// escaped pages, never user file bytes) still answer on the app origin,
// and every HTML response that does is CSP-sandboxed as defence in depth.

import {
  canonicalRouteFor,
  contentTypeFor,
  escapeHtml,
  extOf,
  hasSiteAccess,
  normalizeSitePath,
  notFoundHtml,
  passwordGateHtml,
  pickFile,
  prepareHtml,
  recordSubmission,
  resolveSite,
  resolveSiteFile,
  siteCookieValue,
} from "./site-platform.server";
import { edgeCacheMatch, edgeCachePut, withEdgeCacheHeader } from "./site-edge-cache.server";

const APP_HOST = "blackwhole.online";
const SITE_PATH_PREFIX = "/s/";
const PUBLISHED_PATH_PREFIX = "/p/";

function isReservedHost(host: string): boolean {
  const h = host.split(":")[0].toLowerCase();
  // The Cloudflare dashboard's authenticated preview rewrites the request to
  // this hostname, even when its HTTP panel is given the canonical app URL.
  // Keep workers.dev and version URLs disabled; never reserve a wildcard.
  const isOwnedWorkerPreview =
    process.env["BW_SUPABASE_ONLY"] === "1" && h === "blackwhole-app.parulnirpesh.workers.dev";
  return (
    isOwnedWorkerPreview ||
    h === APP_HOST ||
    h === `www.${APP_HOST}` ||
    // The app host is Black Whole itself, never a tenant site: without this
    // it routed as a tenant and resolved (or 404'd) as a published site.
    h === `app.${APP_HOST}` ||
    h === "localhost" ||
    h.endsWith(".base44.com") ||
    h.endsWith(".lovable.app") ||
    h.endsWith(".lovableproject.com") ||
    h.endsWith(".localhost")
  );
}

export type Route =
  | { kind: "tenant"; slugHint: string | null; path: string; base: string }
  | { kind: "path"; slug: string; path: string; base: string };

/**
 * Canonical trailing slash for a published site's root.
 *
 * A site root is a directory, and the pages use relative links and assets
 * (href="tutors.html", css/styles.css, js/app.js). At /p/<slug> with no
 * trailing slash the browser resolves those against /p/ instead of
 * /p/<slug>/, so the stylesheet and JS 404 and every link escapes the slug
 * (live check 2026-12-08: the bare /p/<slug> URLs rendered unstyled with no
 * tutor cards, while the same URLs with a trailing slash rendered fully
 * styled). The bare slug root must therefore redirect to its slashed form.
 * Inner pages, assets and tenant roots are untouched, and the query string
 * is preserved so tracking/app params survive the hop. Returns the redirect
 * target, or null when no redirect applies.
 *
 * NOTE (2026-12-13 origin isolation): the request handler no longer uses
 * this — a bare /p/<slug> now 301s straight to https://<slug>…/ in one
 * hop after resolving the site. Kept exported for its pinned tests and
 * any caller that still needs the path-alias form.
 */
export function slashRedirectFor(route: Route, url: URL): string | null {
  if (route.kind !== "path") return null;
  if (route.path !== "/") return null;
  if (url.pathname.endsWith("/")) return null;
  return `${route.base}${url.search}`;
}

/**
 * Canonical clean URL for a .html address.
 *
 * A visitor (or a bookmark, or an old link) can still land on
 * /p/<slug>/tutors.html — or on the file's own path, /p/<slug>/pages/tutors.html.
 * The address bar must show the route name instead, so the .html form
 * redirects to the clean route: /p/<slug>/tutors, /p/<slug>/ for
 * index.html. The query string is preserved. Only when the clean route
 * resolves to a real file — a .html URL with nothing behind it falls
 * through to the SPA fallback / 404 below instead of redirecting to a
 * dead clean address. The 404 page itself has no route and never redirects.
 */
export function htmlRedirectFor(
  route: Route,
  url: URL,
  files: Record<string, string>,
): string | null {
  const inner = route.path;
  if (!/\.html?$/i.test(inner)) return null;
  const resolved = resolveSiteFile(files, "/index.html", inner);
  if (!resolved) return null;
  const clean = canonicalRouteFor(resolved.file);
  if (!clean) return null;
  const target = clean === "/" ? route.base : `${route.base.replace(/\/$/, "")}${clean}`;
  return `${target}${url.search}`;
}

export function routeFor(url: URL, host: string): Route | null {
  const safeHost = host.split(":")[0].toLowerCase();

  // Custom domain or tenant subdomain.
  if (!isReservedHost(safeHost)) {
    return { kind: "tenant", slugHint: null, path: normalizeSitePath(url.pathname), base: "/" };
  }
  // /s/<slug>/rest… and /p/<slug>/rest… on a reserved app host (apex, www,
  // app, localhost and the Lovable/Base44 preview hosts — every host
  // isReservedHost claims). These path aliases must NEVER serve the site's
  // files: that is user HTML executing on the app origin (see the header
  // comment). The handler resolves the slug only to 301 GET/HEAD to the
  // site's subdomain address and to answer the platform POST endpoints
  // (__bw/submit, __bw/unlock) for already-shared pages. /p/ was the
  // public published address and /s/ the legacy share prefix; both keep
  // working as redirect aliases, so old links land on the real address.
  const pathname = url.pathname;
  for (const prefix of [SITE_PATH_PREFIX, PUBLISHED_PATH_PREFIX]) {
    if (pathname === prefix.slice(0, -1)) return null;
    if (pathname.startsWith(prefix)) {
      const rest = pathname.slice(prefix.length);
      const slash = rest.indexOf("/");
      const slug = (slash === -1 ? rest : rest.slice(0, slash)).trim().toLowerCase();
      if (!slug) return null;
      const inner = slash === -1 ? "/" : rest.slice(slash);
      return { kind: "path", slug, path: normalizeSitePath(inner), base: `${prefix}${slug}/` };
    }
  }
  return null;
}

/**
 * Defence-in-depth CSP for any HTML this handler still emits on a reserved
 * app host (platform pages only: password gate, form thank-you, 404s — the
 * redirect above means user files should never reach here). The sandbox
 * puts the document in an opaque origin, so even a missed branch cannot
 * read the app origin's localStorage session. Tenant/custom hosts never
 * get it: a site on its own origin keeps its own storage and cookies.
 * Tokens match the p.$slug wrapper's iframe sandbox.
 */
export const APP_ORIGIN_SANDBOX_CSP =
  "sandbox allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox";

/** Asset types that execute script when navigated to directly. */
export function isScriptableContentType(contentType: string): boolean {
  const type = contentType.split(";")[0].trim().toLowerCase();
  return (
    type === "image/svg+xml" ||
    type === "application/xml" ||
    type === "text/xml" ||
    type === "application/xhtml+xml"
  );
}

function html(
  body: string,
  status = 200,
  extra: Record<string, string> = {},
  sandboxOnAppOrigin = false,
): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "x-frame-options": "SAMEORIGIN",
      "referrer-policy": "strict-origin-when-cross-origin",
      ...(sandboxOnAppOrigin ? { "content-security-policy": APP_ORIGIN_SANDBOX_CSP } : {}),
      ...extra,
    },
  });
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

// ---------------------------------------------------------------------------
// User-generated sites stay out of the reviewed/indexed corpus (AdSense
// "Low value content", 2026-12-12 report A1). Every response this handler
// produces — subdomain, /p/ and /s/ serving, HTML, assets, redirects, the
// password gate, form endpoints and handler 404s — carries
// `X-Robots-Tag: noindex, follow`, stamped centrally in handleSiteRequest
// below so no branch (including an edge-cache hit stored before this
// header existed) can leak an indexable copy. HTML additionally carries a
// canonical Link to the site's single subdomain address.
// ---------------------------------------------------------------------------

export const TENANT_ROBOTS_TAG = "noindex, follow";

/** robots.txt served on tenant hosts: nothing here is crawlable inventory. */
export const TENANT_ROBOTS_TXT = "User-agent: *\nDisallow: /\n";

/**
 * The one canonical address for a published site: its claimed subdomain, or
 * its slug when no subdomain was explicitly claimed. Always the subdomain
 * form — including for sites with a custom domain, per the product rule
 * that every published site lives at <name>.blackwhole.online. The inner
 * path is preserved; the query string is not part of a canonical.
 */
export function tenantCanonicalUrl(
  site: { slug: string; subdomain: string | null },
  innerPath: string,
): string {
  const label = (site.subdomain ?? site.slug).toLowerCase().replace(/[^a-z0-9-]/g, "");
  const path = innerPath.startsWith("/") ? innerPath : `/${innerPath}`;
  return `https://${label}.${APP_HOST}${path}`;
}

/** Inner (site-relative) path of a routed request, for the canonical. */
export function tenantInnerPath(route: Route, url: URL): string {
  if (route.kind === "tenant") return route.path;
  return url.pathname.slice(route.base.length - 1) || "/";
}

/** Canonical Link header value for tenant HTML serving. */
export function tenantCanonicalLink(
  site: { slug: string; subdomain: string | null },
  route: Route,
  url: URL,
): string {
  return `<${tenantCanonicalUrl(site, tenantInnerPath(route, url))}>; rel="canonical"`;
}

/**
 * Tenant hosts must not serve the apex robots.txt/ads.txt (every user
 * subdomain otherwise claims the apex crawl rules and ad-seller identity),
 * and a user site file with either name must not win either — on the
 * tenant host or under its /p/<slug>/ and /s/<slug>/ addresses, where
 * route.path is the site-relative path. Returns the interception
 * response, or null when this is not a tenant meta file. Apex/app hosts
 * are unaffected: their /robots.txt and /ads.txt route is null here and
 * falls through to the app server routes (src/lib/apex-meta-files.ts).
 * NOTE: this only runs because no public/robots.txt or public/ads.txt
 * static file exists to shadow it — the platform serves public/ assets
 * for every host before app code (live check 2026-12-12). Do not
 * re-add those static files.
 */
export function tenantMetaFileResponse(route: Route, method: string): Response | null {
  if (method !== "GET" && method !== "HEAD") return null;
  if (route.path === "/robots.txt") {
    return new Response(TENANT_ROBOTS_TXT, {
      status: 200,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "public, max-age=3600",
      },
    });
  }
  if (route.path === "/ads.txt") {
    // No ad-seller declaration on a tenant host: empty, not the apex record.
    return new Response("", {
      status: 200,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "public, max-age=3600",
      },
    });
  }
  return null;
}

/**
 * Returns a Response when this request is a published site, or null when the
 * app should handle it. Never throws: a broken site must not break the app.
 *
 * Every non-null response is stamped `X-Robots-Tag: noindex, follow` here,
 * after the inner handler returns. Stamping centrally (rather than per
 * branch) covers redirects, gates, 404s and assets, and re-stamps
 * edge-cache hits — the cache key is the full request URL including host,
 * so a stored copy can never be served under a different host, but a copy
 * stored before this header existed would otherwise stay indexable for
 * its TTL (60 s HTML, 3600 s assets).
 */
export async function handleSiteRequest(request: Request): Promise<Response | null> {
  const response = await handleSiteRequestInner(request);
  if (!response) return null;
  const headers = new Headers(response.headers);
  headers.set("x-robots-tag", TENANT_ROBOTS_TAG);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function handleSiteRequestInner(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const host = (
    request.headers.get("x-bw-site-host") ??
    request.headers.get("host") ??
    url.host
  ).toLowerCase();
  const route = routeFor(url, host);
  if (!route) return null;

  // Tenant robots.txt/ads.txt interception, before the edge cache and the
  // database: it must win over a user site file with either name and over
  // a cached copy of one, and it holds even for a tenant host that
  // resolves to no site. (Apex content is served by app routes, not
  // static files — see tenantMetaFileResponse.)
  const metaFile = tenantMetaFileResponse(route, request.method);
  if (metaFile) return metaFile;

  // Edge cache: a warm entry answers without touching the database at
  // all. This is the layer that survives across Worker isolates — the
  // in-memory site cache could not (see site-edge-cache.server.ts).
  // Password-gated sites are never stored (the put below is gated), so an
  // entry can only exist for a URL that was public when it was stored;
  // every mutation that can change what a URL serves purges the site's
  // entries, and the 60 s TTL is the backstop.
  // TENANT HOSTS ONLY: a path-alias entry stored before the origin-
  // isolation redirect shipped is user HTML on the app origin and must
  // never be served again — path requests always resolve and redirect.
  // (Purge still enumerates the /p/ and /s/ URLs, so republish evicts
  // those stale entries; the TTL is the backstop.)
  if (request.method === "GET" && route.kind === "tenant") {
    const cached = await edgeCacheMatch(request);
    if (cached) return cached;
  }

  // Time the database load: the live TTFB decomposition needs the DB
  // share on every response (round 7) — see x-bw-db-ms below.
  let dbMs = 0;
  try {
    const dbStart = Date.now();
    const site = await resolveSite({
      host: route.kind === "tenant" ? host : null,
      slug: route.kind === "path" ? route.slug : route.slugHint,
    });
    dbMs = Date.now() - dbStart;
    if (!site) {
      // A tenant host that resolves to nothing is a real 404, not the app.
      if (route.kind === "tenant") {
        return html(notFoundHtml("This site", "/"), 404);
      }
      return null;
    }

    const base = route.base;
    const isSubmit = route.path.startsWith("/__bw/submit");
    const isUnlock = route.path.startsWith("/__bw/unlock");
    const origin = `${url.protocol}//${host}`;
    // A path route exists only on a reserved app host, so this is exactly
    // "this response would be emitted on the app origin".
    const onAppOrigin = route.kind === "path";

    // ---- Origin isolation: path aliases redirect, never serve ----
    // GET/HEAD /p/<slug>/… and /s/<slug>/… 301 to the site's one real
    // address (claimed subdomain, slug fallback), inner path and query
    // preserved. This runs before the unpublished/password/file branches:
    // the tenant host answers all of those on its own origin (gate cookie
    // included). Unknown slugs already fell through to the app above.
    // The bare /p/<slug> form redirects in the same single hop — its
    // inner path is the site root. tenantInnerPath is only valid once
    // the pathname actually carries the slashed base.
    if (onAppOrigin && (request.method === "GET" || request.method === "HEAD")) {
      const innerPath = url.pathname.startsWith(route.base) ? tenantInnerPath(route, url) : "/";
      return new Response(null, {
        status: 301,
        headers: { location: `${tenantCanonicalUrl(site, innerPath)}${url.search}` },
      });
    }

    // Unpublished projects are private previews: nothing is served and no
    // forms are accepted from the public runtime, password or not.
    if (!site.published) {
      if (isSubmit) return json({ ok: false, error: "not found" }, 404);
      return html(notFoundHtml(site.name, base), 404, {}, onAppOrigin);
    }

    // ---- Form submissions (this is what makes a "Contact us" button real) ----
    if (isSubmit) {
      if (request.method !== "POST") return json({ ok: false, error: "POST only" }, 405);
      if (site.access === "password" && !hasSiteAccess(request, site)) {
        return json({ ok: false, error: "locked" }, 403);
      }
      const contentType = request.headers.get("content-type") ?? "";
      let payload: Record<string, unknown> = {};
      if (contentType.includes("application/json")) {
        payload = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      } else {
        const form = await request.formData().catch(() => null);
        if (form) {
          for (const [k, v] of form.entries()) {
            payload[k] = typeof v === "string" ? v.slice(0, 4000) : "[file]";
          }
        }
      }
      // Honeypot: agents are told to add one; bots fill it.
      if (typeof payload._gotcha === "string" && payload._gotcha.trim()) {
        return json({ ok: true });
      }
      delete payload._gotcha;
      const formName = url.searchParams.get("form") ?? "contact";
      const result = await recordSubmission(site, formName, payload, request);
      if (!result.ok) return json({ ok: false, error: "could not save" }, 500);
      if ((request.headers.get("accept") ?? "").includes("text/html")) {
        return html(
          `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Thanks — ${escapeHtml(site.name)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.6 ui-sans-serif,system-ui,sans-serif;background:#0b0b0c;color:#f5f2ec;text-align:center;padding:24px}a{color:#f5f2ec}</style>
</head><body><main><h1 style="font-size:22px;margin:0 0 8px">Message sent</h1>
<p style="color:#a1a1aa">Thanks — the site owner has it.</p>
<p><a href="${base}">Back to the site</a></p></main></body></html>`,
          200,
          {},
          onAppOrigin,
        );
      }
      return json({ ok: true });
    }

    // ---- Password unlock for private sites ----
    if (isUnlock) {
      if (request.method !== "POST")
        return html(passwordGateHtml(site, base), 405, {}, onAppOrigin);
      if (site.access !== "password" || !site.passwordHash) return json({ ok: false, error: "locked" }, 403);
      const form = await request.formData().catch(() => null);
      const given = String(form?.get("password") ?? "");
      const { verifySitePassword } = await import("./site-platform.server");
      const ok = await verifySitePassword(given, site.passwordHash);
      if (!ok)
        return html(
          passwordGateHtml(site, base, "That password is not right."),
          401,
          {},
          onAppOrigin,
        );
      const cookie = `${`bw_site_${site.slug.replace(/[^a-z0-9_-]/gi, "")}`}=${siteCookieValue(
        site.slug,
        site.passwordHash,
      )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`;
      return new Response(null, {
        status: 303,
        headers: { location: base, "set-cookie": cookie },
      });
    }

    // ---- Origin isolation, non-GET/HEAD ----
    // Submit/unlock POSTs above are the only path-alias requests answered
    // on the app origin, and neither returns user file bytes (JSON, or
    // the platform's escaped thank-you/gate pages, CSP-sandboxed). Every
    // other method on a path alias 308-redirects to the tenant address —
    // method and body preserved for a form posting at a page URL — so
    // the file-serving branch below is unreachable on reserved hosts for
    // ANY method, not just GET/HEAD.
    if (onAppOrigin) {
      const innerPath = url.pathname.startsWith(route.base) ? tenantInnerPath(route, url) : "/";
      return new Response(null, {
        status: 308,
        headers: { location: `${tenantCanonicalUrl(site, innerPath)}${url.search}` },
      });
    }

    // ---- Access gate ----
    if (site.access === "password" && !hasSiteAccess(request, site)) {
      return html(passwordGateHtml(site, base), 401, { "cache-control": "no-store" }, onAppOrigin);
    }

    // ---- Files (tenant/custom hosts only — see the guards above) ----
    // Canonical clean URL for a .html address: /p/<slug>/tutors.html (or a
    // pasted /pages/tutors.html) redirects to /p/<slug>/tutors, so the
    // address bar shows the route name, never a file name. Only when the
    // clean route resolves to a real file — a .html URL with no file
    // behind it falls through to the SPA fallback / 404 below.
    const htmlTarget = htmlRedirectFor(route, url, site.files);
    if (htmlTarget) {
      return new Response(null, {
        status: 301,
        headers: { location: htmlTarget },
      });
    }

    const filePath = route.path;
    const content = pickFile(site.files, filePath === "/__bw/submit" ? "/" : filePath);

    if (content === null) {
      // SPA-style sites (single index.html) still handle unknown routes.
      const index = pickFile(site.files, "/");
      if (
        index !== null &&
        /\.html?$/i.test(Object.keys(site.files).find((p) => site.files[p] === index) ?? "")
      ) {
        const indexPath =
          Object.keys(site.files).find((p) => site.files[p] === index) ?? "/index.html";
        const body = prepareHtml(index, {
          base,
          slug: site.slug,
          filePath: indexPath,
          files: site.files,
        });
        return html(
          body,
          200,
          {
            "cache-control": "no-store",
            link: tenantCanonicalLink(site, route, url),
          },
          onAppOrigin,
        );
      }
      const notFound = pickFile(site.files, "/404.html");
      if (notFound) {
        return html(
          prepareHtml(notFound, {
            base,
            slug: site.slug,
            filePath: "/404.html",
            files: site.files,
          }),
          404,
          {},
          onAppOrigin,
        );
      }
      return html(notFoundHtml(site.name, base), 404, { "cache-control": "no-store" }, onAppOrigin);
    }

    const resolvedPath = Object.keys(site.files).find((p) => site.files[p] === content) ?? filePath;
    const type = contentTypeFor(resolvedPath);
    const isHtml = type.startsWith("text/html");

    if (!isHtml) {
      // Assets: cache hard, they are versioned by the publish that shipped them.
      // Stored in the edge cache too — an asset fetch otherwise pays the
      // same resolveSite lookup as a page. Never for password-gated sites:
      // the content is the same bytes, but a cached copy must not be
      // servable to a visitor without the gate cookie.
      const response = new Response(content, {
        status: 200,
        headers: {
          "content-type": type,
          "cache-control": "public, max-age=3600",
          "x-content-type-options": "nosniff",
          // Defence in depth: script-bearing assets (SVG/XML) sandboxed
          // if this branch is ever reached on the app origin again.
          ...(onAppOrigin && isScriptableContentType(type)
            ? { "content-security-policy": APP_ORIGIN_SANDBOX_CSP }
            : {}),
        },
      });
      const stored =
        route.kind === "tenant" &&
        site.access !== "password" &&
        (await edgeCachePut(request, response));
      // Set AFTER the put: edgeCachePut stores a copy built from the
      // response as passed, so this header never leaks into the cached
      // copy — a hit did no DB work, so it must not carry a stale number.
      response.headers.set("x-bw-db-ms", String(dbMs));
      if (stored) {
        return withEdgeCacheHeader(response, false);
      }
      return response;
    }

    const prepared = prepareHtml(content, {
      base,
      slug: site.slug,
      filePath: resolvedPath,
      files: site.files,
    });

    const seoHeaders: Record<string, string> = {
      "cache-control": site.access === "password" ? "no-store" : "public, max-age=60",
      // Canonical to the single subdomain address, always — claimed
      // subdomain or slug fallback, tenant host, /p/ and /s/ alike — so
      // the three addresses never read as three indexable copies. The
      // noindex X-Robots-Tag is stamped centrally in handleSiteRequest.
      // This header is baked into the edge-cached copy, which is safe:
      // the cache key is the full request URL including host, and the
      // canonical depends only on the site + inner path, not the host
      // the request arrived on.
      link: tenantCanonicalLink(site, route, url),
    };
    if (route.kind === "tenant") {
      seoHeaders["x-bw-address"] = "subdomain";
    }

    // A missing extension on an asset path is a 404, not the homepage.
    if (!extOf(resolvedPath) && route.path !== "/" && !prepared.includes("<html")) {
      return html(notFoundHtml(site.name, base), 404, {}, onAppOrigin);
    }

    // Pages are edge-cached like assets (see the asset branch above):
    // the stored copy carries `public, max-age=60`, and a republish
    // purges the site's URLs. Password-gated sites are never stored.
    // The MISS header is only added when the response was actually
    // stored — a POST, or a runtime without the Cache API, gets no
    // header at all rather than a misleading MISS.
    const response = html(prepared, 200, seoHeaders, onAppOrigin);
    const stored =
      route.kind === "tenant" &&
      site.access !== "password" &&
      (await edgeCachePut(request, response));
    // x-bw-db-ms: milliseconds the database load (resolveSite) took on
    // THIS request, so a live curl can split TTFB into DB time vs
    // everything else (cold isolate, proxy, TLS). Set after the put so
    // the stored copy never carries a stale number (see asset branch).
    response.headers.set("x-bw-db-ms", String(dbMs));
    if (stored) {
      return withEdgeCacheHeader(response, false);
    }
    return response;
  } catch (error) {
    console.error("[site-platform] request failed", error);
    return null;
  }
}
