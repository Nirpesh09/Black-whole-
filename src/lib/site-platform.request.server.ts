// Request-level glue for the site platform: decides whether a request belongs to
// a published site, and answers it completely (HTML, assets, form posts, password
// unlock) without touching the React app.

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
  return (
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
  // /s/<slug>/rest… and /p/<slug>/rest… on the app host: the same file-tree
  // serving. /p/ is the public published address (the "Publish to Black
  // Whole" link and the address visitors share); /s/ is the legacy share
  // prefix. Both resolve the slug to the published site and serve its files,
  // so a multi-page site's pages, CSS and JS all load under either prefix.
  // (Before this, /p/ fell through to the React app, which rendered the
  // published homepage as a single srcDoc iframe: relative asset URLs
  // resolved against the app origin and never loaded, and inner links had
  // no sub-route so they landed on "Site not found".)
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

function html(body: string, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "x-frame-options": "SAMEORIGIN",
      "referrer-policy": "strict-origin-when-cross-origin",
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
 * and a user site file with either name must not win either. Returns the
 * interception response, or null when this is not a tenant meta file.
 * Apex/app hosts are unaffected: route is null or a /p//s/ path there.
 */
export function tenantMetaFileResponse(route: Route, method: string): Response | null {
  if (route.kind !== "tenant") return null;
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
  // database: it must win over a user site file with either name, over a
  // cached copy of one, and over the apex static files, and it holds even
  // for a tenant host that resolves to no site.
  const metaFile = tenantMetaFileResponse(route, request.method);
  if (metaFile) return metaFile;

  // Bare slug root without a trailing slash — no site data is needed to
  // answer this, so redirect BEFORE the database lookup. The old code did
  // the full resolveSite first, so even the redirect paid the whole lookup
  // (live curl 2026-12-08: 3.98 s TTFB on a 301). GET/HEAD only: a POST to
  // the bare root keeps the old path below so its body is not lost. An
  // unknown slug still ends at the app's SiteNotFound and an unpublished
  // site still ends at its 404 — both after one extra hop.
  if (request.method === "GET" || request.method === "HEAD") {
    const earlySlash = slashRedirectFor(route, url);
    if (earlySlash) {
      return new Response(null, {
        status: 301,
        headers: { location: earlySlash },
      });
    }
  }

  // Edge cache: a warm entry answers without touching the database at
  // all. This is the layer that survives across Worker isolates — the
  // in-memory site cache could not (see site-edge-cache.server.ts).
  // Password-gated sites are never stored (the put below is gated), so an
  // entry can only exist for a URL that was public when it was stored;
  // every mutation that can change what a URL serves purges the site's
  // entries, and the 60 s TTL is the backstop.
  if (request.method === "GET") {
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

    // Unpublished projects are private previews: nothing is served and no
    // forms are accepted from the public runtime, password or not.
    if (!site.published) {
      if (isSubmit) return json({ ok: false, error: "not found" }, 404);
      return html(notFoundHtml(site.name, base), 404);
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
        );
      }
      return json({ ok: true });
    }

    // ---- Password unlock for private sites ----
    if (isUnlock) {
      if (request.method !== "POST") return html(passwordGateHtml(site, base), 405);
      const form = await request.formData().catch(() => null);
      const given = String(form?.get("password") ?? "");
      const { verifySitePassword } = await import("./site-platform.server");
      const ok = await verifySitePassword(given, site.passwordHash);
      if (!ok) return html(passwordGateHtml(site, base, "That password is not right."), 401);
      const cookie = `${`bw_site_${site.slug.replace(/[^a-z0-9_-]/gi, "")}`}=${siteCookieValue(
        site.slug,
        site.passwordHash ?? "",
      )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`;
      return new Response(null, {
        status: 303,
        headers: { location: base, "set-cookie": cookie },
      });
    }

    // ---- Access gate ----
    if (site.access === "password" && site.passwordHash && !hasSiteAccess(request, site)) {
      return html(passwordGateHtml(site, base), 401, { "cache-control": "no-store" });
    }

    // ---- Files ----
    // Bare slug root without a trailing slash: relative links and assets
    // would resolve against /p/ (or /s/) instead of /p/<slug>/, so redirect
    // to the canonical slashed root. GET/HEAD already returned from the
    // early redirect above (before the database lookup); this block only
    // ever fires for other methods, preserving their old behaviour.
    // Only for a real, published site — unknown slugs already fell through
    // to the app's SiteNotFound above, and unpublished sites keep their 404.
    const slashTarget = slashRedirectFor(route, url);
    if (slashTarget) {
      return new Response(null, {
        status: 301,
        headers: { location: slashTarget },
      });
    }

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
        return html(body, 200, {
          "cache-control": "no-store",
          link: tenantCanonicalLink(site, route, url),
        });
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
        );
      }
      return html(notFoundHtml(site.name, base), 404, { "cache-control": "no-store" });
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
        },
      });
      const stored = site.access !== "password" && (await edgeCachePut(request, response));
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
      return html(notFoundHtml(site.name, base), 404);
    }

    // Pages are edge-cached like assets (see the asset branch above):
    // the stored copy carries `public, max-age=60`, and a republish
    // purges the site's URLs. Password-gated sites are never stored.
    // The MISS header is only added when the response was actually
    // stored — a POST, or a runtime without the Cache API, gets no
    // header at all rather than a misleading MISS.
    const response = html(prepared, 200, seoHeaders);
    const stored = site.access !== "password" && (await edgeCachePut(request, response));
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
