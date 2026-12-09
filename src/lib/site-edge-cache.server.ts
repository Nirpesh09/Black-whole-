// ---------------------------------------------------------------------------
// Edge cache for published sites (Cloudflare Cache API, `caches.default`).
//
// Why this layer exists — measured, 2026-12-08:
//
//   * Every request for a published site — every page AND every asset —
//     took 3–4.5 s TTFB, with repeat requests no faster. The cause is the
//     origin path: a cold Worker isolate runs resolveSite + loadSite
//     (Supabase round-trips) for every single request.
//   * The round-4 in-memory site cache did not move TTFB at all: Worker
//     isolates are NOT reused across requests in this deployment (the
//     `x-deployment-id` header changes on every request, and repeat
//     requests never got faster), so the cache is always cold. It has been
//     removed from site-platform.server.ts — it only added a second stale
//     layer that would have defeated the purge below.
//   * The browser cannot help either: published HTML arrives with
//     `Cache-Control: no-cache, must-revalidate, max-age=0` even though the
//     handler sets `public, max-age=60`. The override is downstream of our
//     code — the app shell (`/`) returns the same no-cache header, and our
//     own Nitro routeRules set no cache-control on /p/** — so setting
//     headers alone will never make HTML cacheable. The Cache API is the
//     fix: `cache.put` / `cache.match` happen INSIDE the Worker, before the
//     response reaches whatever rewrites the header, and a hit answers
//     with zero database queries.
//
// ROUND-6 CORRECTION (2026-12-08): the first version used
// `caches.default` — and it never worked in production (no `x-bw-cache`
// header on any response, TTFB still 3–4 s). The reason is the deployment
// model: Lovable serves this Worker through a dynamic worker loader
// (`fetchFromDynamicWorkerLoader`, per-project `_worker_bundle.json` —
// i.e. Cloudflare Workers for Platforms dispatch). In a dispatch
// namespace's default "untrusted" mode, Cloudflare DISABLES
// `caches.default` for every Worker in the namespace (Workers for
// Platforms docs, "Worker Isolation", 2026-12-08) — so `edgeCache()`
// returned null and every helper silently degraded to no caching. The
// code path itself was proven live (the bare-root 301 dropped to ~0.9 s
// after round 5 moved it before the DB lookup, and the handler's
// canonical `Link` header reaches the client), so the missing header
// could only mean the put never stored. The fix is a NAMED cache via
// `caches.open(...)`: in untrusted mode each Worker still gets its own
// isolated cache through the Cache API — per-worker isolation is exactly
// what we want (one project's Worker caches only its own sites; keys
// are full URLs including host, so slugs cannot leak across sites
// either). The named cache is still per-colo (Cache API contents do not
// replicate across data centers), so a first request from a new colo
// MISSES; repeats from the same colo HIT. When `caches.open` is
// unavailable (local dev, tests, a runtime without the Cache API) every
// helper still degrades to a no-op and the handler behaves exactly as
// before — slower, but correct.
//
// How it works:
//   * GET requests for real files of a public, published site are stored
//     under their full URL (query string included — `?subject=` and `?q=`
//     are part of the key) with the TTL the handler already sets (60 s
//     HTML, 3600 s assets). A hit returns the stored bytes directly.
//   * Password-gated sites are NEVER stored: the put is gated on
//     `site.access !== "password"` after resolveSite, and the match can
//     only return an entry that was stored while the site was public.
//     Every mutation that can change what a URL serves — publish,
//     unpublish, settings (access / password / subdomain / custom
//     domain), rollback, console save/delete — purges that site's URLs
//     (see purgeSiteEdgeCache), so the transition window is bounded by
//     the time between the mutation and the purge completing; the 60 s
//     TTL is the backstop if a purge ever misses.
//   * The token-gated preview route (/api/preview) never goes through
//     handleSiteRequest, so it is excluded by construction — and the
//     match/put helpers refuse /__bw/* paths (form submit, password
//     unlock) and non-GET methods outright.
//   * When `caches` is unavailable (local dev, tests, a runtime without
//     the Cache API) every helper degrades to a no-op and the handler
//     behaves exactly as before — slower, but correct.
// ---------------------------------------------------------------------------

import { canonicalRouteFor, normalizeSitePath } from "./site-platform.server";

/** TTL for cached HTML pages (seconds). Same as the handler's max-age. */
export const EDGE_CACHE_HTML_TTL_SECONDS = 60;
/** TTL for cached assets (seconds). Same as the handler's max-age. */
export const EDGE_CACHE_ASSET_TTL_SECONDS = 3600;

/** Observability header: HIT on a cache hit, MISS on a cache miss. */
export const EDGE_CACHE_HEADER = "x-bw-cache";

const APP_HOST = "blackwhole.online";

/**
 * Name of the per-Worker cache. `caches.default` is DISABLED in this
 * deployment (Workers for Platforms dispatch namespace, untrusted mode —
 * see the header comment), so the edge cache lives in a named cache
 * instead. The name is fixed: the cache is already isolated per Worker
 * by the platform, and all of a site's URLs are keyed by full URL
 * including host.
 */
export const EDGE_CACHE_NAME = "bw-site-cache";

/**
 * The Worker edge cache, or null where the Cache API is unavailable.
 * Opens the named cache on every call (cheap — the runtime returns the
 * same cache object) so tests can swap the `caches` global between
 * calls; never memoizes a null, so a transient failure does not poison
 * later requests.
 */
export async function edgeCache(): Promise<Cache | null> {
  try {
    const cachesGlobal = (globalThis as { caches?: CacheStorage }).caches;
    if (!cachesGlobal || typeof cachesGlobal.open !== "function") return null;
    return await cachesGlobal.open(EDGE_CACHE_NAME);
  } catch {
    return null;
  }
}

/**
 * Whether this request may be served from / stored in the edge cache.
 * Only plain GETs for site content — never form submissions, password
 * unlocks, or any other method.
 */
export function isEdgeCacheableRequest(request: Request): boolean {
  if (request.method !== "GET") return false;
  const url = new URL(request.url);
  // Virtual platform paths (/__bw/submit, /__bw/unlock) live under the
  // site prefix — they are dynamic/auth-related and must never be cached.
  if (url.pathname.split("/").includes("__bw")) return false;
  return true;
}

export function withEdgeCacheHeader(response: Response, hit: boolean): Response {
  const headers = new Headers(response.headers);
  headers.set(EDGE_CACHE_HEADER, hit ? "HIT" : "MISS");
  return new Response(response.body, { status: response.status, headers });
}

function stripUncacheableHeaders(headers: Headers): Headers {
  const out = new Headers(headers);
  // A cached copy must never carry a cookie to the next visitor — and
  // must never be labelled with a previous request's HIT/MISS.
  out.delete("set-cookie");
  out.delete(EDGE_CACHE_HEADER);
  return out;
}

/**
 * Return the stored response for this URL, or null on a miss / when the
 * Cache API is unavailable / on any error. The hit carries
 * `x-bw-cache: HIT` so a live curl can tell a hit from a miss.
 */
export async function edgeCacheMatch(request: Request): Promise<Response | null> {
  if (!isEdgeCacheableRequest(request)) return null;
  const cache = await edgeCache();
  if (!cache) return null;
  try {
    const hit = await cache.match(request);
    if (!hit) return null;
    return withEdgeCacheHeader(hit, true);
  } catch {
    return null;
  }
}

/**
 * Store a 200 response under its full request URL (query string
 * included). Returns true when stored. Never throws. Only the handler's
 * real-file branches call this — the SPA fallback, 404s, redirects,
 * password gates and form endpoints are never stored.
 */
export async function edgeCachePut(request: Request, response: Response): Promise<boolean> {
  if (!isEdgeCacheableRequest(request)) return false;
  if (response.status !== 200) return false;
  const cache = await edgeCache();
  if (!cache) return false;
  try {
    const stored = new Response(response.clone().body, {
      status: response.status,
      headers: stripUncacheableHeaders(response.headers),
    });
    await cache.put(request, stored);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Invalidation
// ---------------------------------------------------------------------------

/**
 * Every URL a site can be served at, for cache purging. Covers the /p/
 * and /s/ path prefixes on the app host, the slug's tenant host, every
 * configured subdomain host and the custom domain — each with the clean
 * route (`/tutors`) and the raw file path (`/tutors.html`, `/css/...`)
 * for every file, plus the site root. Query-string variants (e.g.
 * `/tutors?subject=Mathematics`) cannot be enumerated, so they are left
 * to the 60 s TTL.
 */
export function siteEdgeCacheUrls(opts: {
  slug: string;
  subdomains?: Array<string | null | undefined>;
  customDomains?: Array<string | null | undefined>;
  filePaths: string[];
}): string[] {
  const urls = new Set<string>();
  const routePaths = new Set<string>(["/"]);
  for (const filePath of opts.filePaths) {
    const clean = canonicalRouteFor(filePath);
    if (clean) routePaths.add(clean);
    routePaths.add(normalizeSitePath(filePath));
  }
  for (const prefix of [`/p/${opts.slug}`, `/s/${opts.slug}`]) {
    for (const routePath of routePaths) {
      urls.add(`https://${APP_HOST}${prefix}${routePath === "/" ? "/" : routePath}`);
    }
  }
  const tenantHosts = new Set<string>([`${opts.slug}.${APP_HOST}`]);
  for (const sub of opts.subdomains ?? []) {
    if (sub) tenantHosts.add(`${sub}.${APP_HOST}`);
  }
  for (const domain of opts.customDomains ?? []) {
    if (domain) tenantHosts.add(domain);
  }
  for (const host of tenantHosts) {
    for (const routePath of routePaths) {
      urls.add(`https://${host}${routePath}`);
    }
  }
  return [...urls];
}

/**
 * Drop every cached URL for a site (old slug too, when it changed).
 * Best-effort and never throws: a missed purge is bounded by the 60 s
 * TTL. Returns how many entries were actually deleted.
 */
export async function purgeSiteEdgeCache(opts: {
  slug: string | null;
  oldSlug?: string | null;
  subdomains?: Array<string | null | undefined>;
  customDomains?: Array<string | null | undefined>;
  filePaths: string[];
}): Promise<number> {
  const cache = await edgeCache();
  if (!cache) return 0;
  const slugs = new Set([opts.slug, opts.oldSlug].filter((s): s is string => Boolean(s)));
  let deleted = 0;
  for (const slug of slugs) {
    const urls = siteEdgeCacheUrls({
      slug,
      subdomains: opts.subdomains,
      customDomains: opts.customDomains,
      filePaths: opts.filePaths,
    });
    const results = await Promise.all(
      urls.map(async (url) => {
        try {
          return await cache.delete(url);
        } catch {
          return false;
        }
      }),
    );
    deleted += results.filter(Boolean).length;
  }
  return deleted;
}
