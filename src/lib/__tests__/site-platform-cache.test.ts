import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Regression tests for the 2026-12-08 round-5 live measurement: TTFB on
// published sites was still 3–4.5 s on EVERY request even after round 4
// added an in-memory site cache — because Worker isolates are not reused
// across requests in this deployment (the `x-deployment-id` header
// changes on every request), so the in-memory cache was always cold. The
// browser cannot help either: published HTML arrives with
// `Cache-Control: no-cache` even though the handler sets `public,
// max-age=60` (the override is downstream of our code — the app shell
// `/` returns the same no-cache header, and our Nitro routeRules set no
// cache-control on /p/**). So the caching layer is the Cloudflare Cache
// API, used explicitly inside the Worker: a hit answers with zero
// database queries, before the response reaches whatever rewrites the
// header. ROUND-6 CORRECTION: the first version used `caches.default`,
// which is DISABLED in this deployment — Lovable serves the Worker
// through a dynamic worker loader, i.e. a Workers for Platforms
// dispatch namespace in default "untrusted" mode, where Cloudflare
// disables `caches.default` for every Worker. The cache therefore lives
// in a NAMED cache via `caches.open("bw-site-cache")`, which untrusted
// mode still gives each Worker in isolation. The fake below models
// exactly that: it has NO `default` key, only `open` — so every test
// here proves the code works without `caches.default`.
//
// These tests pin the fix: edge-cache HIT/MISS behaviour, the bare-root
// redirect skipping the database entirely, password-gated sites never
// being cached, non-GET / /__bw/* / fallback / unknown-slug requests
// never touching the cache, TTL expiry, purge-on-republish visibility,
// and graceful degradation when `caches` is unavailable. The round-4
// in-memory site cache is gone — loadSite re-queries on every call by
// design; the edge cache is the caching layer now.
//
// ROUND-7 CORRECTION (2026-12-08): the edge cache is dead in production
// anyway (round 5's `caches.default` is disabled in Lovable's dispatch
// namespace; round 6's named `caches.open` produced no header on any of
// 18 live requests after 10 minutes). The remaining lever is fewer
// database round-trips: a cold page load used to cost 3 queries in two
// sequential round-trips (slug lookup, then configs + file tree), and
// each round-trip from a cold isolate costs ~0.7–1.5 s while DB
// execution itself is ~0.4 ms (EXPLAIN ANALYZE, live). The slug load is
// now ONE embedded PostgREST select (project + configs + files), so a
// cold load costs exactly 1 query — the counts below pin that.
// loadSite(projectId) is unchanged (project row + configs + files = 3)
// because its two reads already run in parallel as one batch.

type Row = Record<string, unknown>;

const PROJECT_ROWS: Row[] = [
  { id: "proj-1", name: "TutorSphere", slug: "tutorsphere", user_id: "u1", published: true },
  { id: "proj-2", name: "Secret Site", slug: "secret-site", user_id: "u1", published: true },
];

const CONFIG_ROWS: Row[] = [
  { key: "ACCESS", value: "public", project_id: "proj-1" },
  { key: "ACCESS", value: "password", project_id: "proj-2" },
  { key: "PASSWORD_HASH", value: "v1:testsalt:testhash", project_id: "proj-2" },
];

const FILE_ROWS: Row[] = [
  {
    path: "/index.html",
    content: "<html><head></head><body>home</body></html>",
    project_id: "proj-1",
  },
  {
    path: "/tutors.html",
    content: "<html><head></head><body>tutors</body></html>",
    project_id: "proj-1",
  },
  { path: "/css/styles.css", content: "body { color: red; }", project_id: "proj-1" },
  { path: "/js/data.js", content: "window.TUTORS = [];", project_id: "proj-1" },
  { path: "/js/app.js", content: "console.log('app');", project_id: "proj-1" },
  {
    path: "/index.html",
    content: "<html><head></head><body>secret home</body></html>",
    project_id: "proj-2",
  },
  {
    path: "/tutors.html",
    content: "<html><head></head><body>secret tutors</body></html>",
    project_id: "proj-2",
  },
];

const ALL_FILES = ["/index.html", "/tutors.html", "/css/styles.css", "/js/data.js", "/js/app.js"];

let queryCount = 0;
const selectLog: string[] = [];

class FakeQuery {
  private table: string;
  private filters: Array<(row: Row) => boolean> = [];

  constructor(table: string) {
    this.table = table;
  }

  select(cols?: string): this {
    if (cols !== undefined) selectLog.push(cols);
    return this;
  }

  eq(col: string, value: unknown): this {
    this.filters.push((row) => row[col] === value);
    return this;
  }

  ilike(col: string, value: unknown): this {
    const needle = String(value).toLowerCase();
    this.filters.push((row) => String(row[col] ?? "").toLowerCase() === needle);
    return this;
  }

  private rows(): Row[] {
    const all =
      this.table === "projects"
        ? PROJECT_ROWS
        : this.table === "project_configs"
          ? CONFIG_ROWS
          : this.table === "site_files"
            ? FILE_ROWS
            : [];
    return all.filter((row) => this.filters.every((f) => f(row)));
  }

  async maybeSingle(): Promise<{ data: Row | null }> {
    queryCount += 1;
    const row = this.rows()[0] ?? null;
    if (row && this.table === "projects") {
      // PostgREST embedding: the round-7 single-query slug load asks
      // for the project's configs and files in the same select, so the
      // row carries them as nested arrays.
      return {
        data: {
          ...row,
          project_configs: CONFIG_ROWS.filter((r) => r.project_id === row.id),
          site_files: FILE_ROWS.filter((r) => r.project_id === row.id),
        },
      };
    }
    return { data: row };
  }

  then(
    resolve: (value: { data: Row[] }) => void,
    reject: (reason: unknown) => void,
  ): Promise<void> {
    queryCount += 1;
    return Promise.resolve({ data: this.rows() }).then(resolve, reject);
  }
}

const fakeDb = {
  from: (table: string) => new FakeQuery(table),
};

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: fakeDb,
}));

// In-memory stand-in for the Cloudflare Cache API: honours the stored
// response's max-age, keys on the full request URL (query included).
class FakeCache {
  store = new Map<string, { res: Response; expiresAt: number }>();

  async match(req: Request | string): Promise<Response | undefined> {
    const url = typeof req === "string" ? req : req.url;
    const hit = this.store.get(url);
    if (!hit) return undefined;
    if (Date.now() > hit.expiresAt) {
      this.store.delete(url);
      return undefined;
    }
    return hit.res.clone();
  }

  async put(req: Request | string, res: Response): Promise<void> {
    const url = typeof req === "string" ? req : req.url;
    const cc = res.headers.get("cache-control") ?? "";
    const m = /max-age=(\d+)/.exec(cc);
    const ttl = m ? Number(m[1]) * 1000 : 0;
    this.store.set(url, { res: res.clone(), expiresAt: Date.now() + ttl });
  }

  async delete(req: Request | string): Promise<boolean> {
    const url = typeof req === "string" ? req : req.url;
    return this.store.delete(url);
  }
}

const fakeCache = new FakeCache();
// Deliberately NO `default` key: in production `caches.default` is
// disabled (dispatch namespace, untrusted mode) and the code must work
// through `caches.open` alone.
const fakeCaches = { open: async () => fakeCache };

// The password gate needs a server secret; the test sets one.
process.env.SITE_GATE_SECRET = "test-gate-secret";

import { handleSiteRequest } from "../site-platform.request.server";
import { EDGE_CACHE_NAME, purgeSiteEdgeCache, siteEdgeCacheUrls } from "../site-edge-cache.server";
import { loadSite, loadSiteBySlug, siteCookieValue } from "../site-platform.server";

const APP = "https://blackwhole.online";
// Origin isolation (2026-12-13 stored-XSS fix): site files are served
// only on the site's own host now — /p/<slug>/ on the app origin 301s to
// the subdomain and never touches the edge cache. The serving/cache
// behaviour below is therefore exercised on the tenant hosts; the apex
// helper remains for the redirect and fall-through cases.
const TENANT = "https://tutorsphere.blackwhole.online";
const SECRET_TENANT = "https://secret-site.blackwhole.online";

async function get(path: string, init?: RequestInit): Promise<Response | null> {
  return handleSiteRequest(new Request(`${APP}${path}`, init));
}

async function getTenant(path: string, init?: RequestInit): Promise<Response | null> {
  return handleSiteRequest(new Request(`${TENANT}${path}`, init));
}

async function getSecret(path: string, init?: RequestInit): Promise<Response | null> {
  return handleSiteRequest(new Request(`${SECRET_TENANT}${path}`, init));
}

describe("edge cache for published sites (round-5: 3–4.5 s TTFB on every request)", () => {
  beforeEach(() => {
    queryCount = 0;
    selectLog.length = 0;
    fakeCache.store.clear();
    vi.stubGlobal("caches", fakeCaches);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("first GET misses and runs the DB queries; second GET hits with zero new queries", async () => {
    const first = await getTenant("/tutors");
    expect(first?.status).toBe(200);
    expect(first?.headers.get("x-bw-cache")).toBe("MISS");
    const firstText = await first?.text();
    expect(firstText).toContain("tutors");
    // Cold path (round 7): one embedded select — project + configs +
    // files in a single round-trip.
    expect(queryCount).toBe(1);

    const second = await getTenant("/tutors");
    expect(second?.status).toBe(200);
    expect(second?.headers.get("x-bw-cache")).toBe("HIT");
    expect(await second?.text()).toBe(firstText);
    expect(queryCount).toBe(1);
  });

  it("assets are edge-cached the same way", async () => {
    const first = await getTenant("/css/styles.css");
    expect(first?.status).toBe(200);
    expect(first?.headers.get("content-type")).toContain("text/css");
    expect(first?.headers.get("x-bw-cache")).toBe("MISS");
    expect(queryCount).toBe(1);

    const second = await getTenant("/css/styles.css");
    expect(second?.headers.get("x-bw-cache")).toBe("HIT");
    expect(queryCount).toBe(1);
  });

  it("a different query string is a different cache entry", async () => {
    const plain = await getTenant("/tutors");
    expect(plain?.headers.get("x-bw-cache")).toBe("MISS");
    expect(queryCount).toBe(1);

    const filtered = await getTenant("/tutors?subject=Mathematics");
    expect(filtered?.headers.get("x-bw-cache")).toBe("MISS");
    expect(queryCount).toBe(2);

    const filteredAgain = await getTenant("/tutors?subject=Mathematics");
    expect(filteredAgain?.headers.get("x-bw-cache")).toBe("HIT");
    expect(queryCount).toBe(2);

    const plainAgain = await getTenant("/tutors");
    expect(plainAgain?.headers.get("x-bw-cache")).toBe("HIT");
    expect(queryCount).toBe(2);
  });

  it("bare /p/<slug> 301s straight to the subdomain and is never cached", async () => {
    // Origin isolation: the redirect needs the claimed subdomain, so it
    // resolves the site (one query) instead of the old no-DB slash hop —
    // and a path-alias response must never enter or leave the edge cache,
    // where a pre-fix entry would be user HTML on the app origin.
    const res = await get("/p/tutorsphere");
    expect(res?.status).toBe(301);
    expect(res?.headers.get("location")).toBe("https://tutorsphere.blackwhole.online/");
    expect(queryCount).toBe(1);
    expect(fakeCache.store.size).toBe(0);

    const inner = await get("/p/tutorsphere/tutors");
    expect(inner?.status).toBe(301);
    expect(inner?.headers.get("location")).toBe("https://tutorsphere.blackwhole.online/tutors");
    expect(fakeCache.store.size).toBe(0);
  });

  it("the entry expires after the TTL and the next GET re-queries", async () => {
    vi.useFakeTimers();
    try {
      const first = await getTenant("/tutors");
      expect(first?.headers.get("x-bw-cache")).toBe("MISS");
      expect(queryCount).toBe(1);
      vi.advanceTimersByTime(61_000);
      const second = await getTenant("/tutors");
      expect(second?.headers.get("x-bw-cache")).toBe("MISS");
      expect(queryCount).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("password-gated sites are never served from the edge cache", async () => {
    // No cookie: the gate answers 401 and stores nothing.
    const gated = await getSecret("/tutors");
    expect(gated?.status).toBe(401);
    expect(gated?.headers.get("x-bw-cache")).toBeNull();
    expect(queryCount).toBe(1);
    expect(fakeCache.store.size).toBe(0);

    // With the gate cookie: the page serves, but is still not stored.
    const cookie = siteCookieValue("secret-site", "v1:testsalt:testhash");
    const authed = await getSecret("/tutors", {
      headers: { cookie: `bw_site_secret-site=${cookie}` },
    });
    expect(authed?.status).toBe(200);
    expect(authed?.headers.get("x-bw-cache")).toBeNull();
    expect(fakeCache.store.size).toBe(0);

    // Without the cookie again: still 401 — no cached 200 leaks through.
    const gatedAgain = await getSecret("/tutors");
    expect(gatedAgain?.status).toBe(401);
    expect(queryCount).toBe(3);
  });

  it("POST never touches the edge cache", async () => {
    const first = await getTenant("/tutors", { method: "POST" });
    expect(first?.status).toBe(200);
    expect(first?.headers.get("x-bw-cache")).toBeNull();
    expect(queryCount).toBe(1);
    expect(fakeCache.store.size).toBe(0);

    const second = await getTenant("/tutors", { method: "POST" });
    expect(second?.status).toBe(200);
    expect(queryCount).toBe(2);
  });

  it("GET /__bw/unlock is never cached", async () => {
    const first = await getTenant("/__bw/unlock");
    expect(first?.status).toBe(405);
    expect(first?.headers.get("x-bw-cache")).toBeNull();
    expect(queryCount).toBe(1);

    const second = await getTenant("/__bw/unlock");
    expect(second?.status).toBe(405);
    expect(queryCount).toBe(2);
    expect(fakeCache.store.size).toBe(0);
  });

  it("unknown slugs fall through to the app and are not cached", async () => {
    expect(await get("/p/no-such-site/tutors")).toBeNull();
    const afterFirst = queryCount;
    expect(afterFirst).toBeGreaterThan(0);
    expect(await get("/p/no-such-site/tutors")).toBeNull();
    expect(queryCount).toBeGreaterThan(afterFirst);
    expect(fakeCache.store.size).toBe(0);
  });

  it("the SPA fallback for an unknown route is not edge-cached", async () => {
    const first = await getTenant("/does-not-exist");
    expect(first?.status).toBe(200);
    expect(first?.headers.get("cache-control")).toContain("no-store");
    expect(first?.headers.get("x-bw-cache")).toBeNull();
    expect(queryCount).toBe(1);

    const second = await getTenant("/does-not-exist");
    expect(second?.status).toBe(200);
    expect(queryCount).toBe(2);
    expect(fakeCache.store.size).toBe(0);
  });

  it("the preview route never goes through the site handler", async () => {
    const res = await get("/api/preview/123e4567-e89b-12d3-a456-426614174000?u=u1&t=x");
    expect(res).toBeNull();
    expect(queryCount).toBe(0);
  });

  it("purge drops the entries; the next GET misses and serves fresh content", async () => {
    const first = await getTenant("/tutors");
    expect(first?.headers.get("x-bw-cache")).toBe("MISS");
    expect(await first?.text()).toContain("tutors");
    await getTenant("/css/styles.css");
    expect(queryCount).toBe(2);

    // Simulate a republish changing the tutors page.
    const row = FILE_ROWS.find((r) => r.project_id === "proj-1" && r.path === "/tutors.html");
    if (row) row.content = "<html><head></head><body>tutors v2</body></html>";
    try {
      // Before the purge the stale copy is still served (TTL window).
      const stale = await getTenant("/tutors");
      expect(stale?.headers.get("x-bw-cache")).toBe("HIT");
      const staleText = await stale?.text();
      expect(staleText).toContain("tutors");
      expect(staleText).not.toContain("v2");

      const deleted = await purgeSiteEdgeCache({
        slug: "tutorsphere",
        filePaths: ALL_FILES,
      });
      expect(deleted).toBeGreaterThanOrEqual(2);

      const fresh = await getTenant("/tutors");
      expect(fresh?.headers.get("x-bw-cache")).toBe("MISS");
      expect(await fresh?.text()).toContain("tutors v2");
      expect(queryCount).toBe(3);
    } finally {
      if (row) row.content = "<html><head></head><body>tutors</body></html>";
    }
  });

  it("siteEdgeCacheUrls enumerates every address form, with no duplicates", async () => {
    const urls = siteEdgeCacheUrls({
      slug: "tutorsphere",
      subdomains: ["tutorsphere"],
      customDomains: ["tutors.example.com"],
      filePaths: ALL_FILES,
    });
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toContain("https://blackwhole.online/p/tutorsphere/tutors");
    expect(urls).toContain("https://blackwhole.online/p/tutorsphere/tutors.html");
    expect(urls).toContain("https://blackwhole.online/s/tutorsphere/tutors");
    expect(urls).toContain("https://blackwhole.online/p/tutorsphere/css/styles.css");
    expect(urls).toContain("https://blackwhole.online/p/tutorsphere/");
    expect(urls).toContain("https://tutorsphere.blackwhole.online/tutors");
    expect(urls).toContain("https://tutorsphere.blackwhole.online/");
    expect(urls).toContain("https://tutors.example.com/tutors");
    expect(urls.some((u) => u.includes("__bw"))).toBe(false);
  });

  it("without a caches global the handler still works (graceful degradation)", async () => {
    vi.unstubAllGlobals();
    try {
      const first = await getTenant("/tutors");
      expect(first?.status).toBe(200);
      expect(first?.headers.get("x-bw-cache")).toBeNull();
      expect(queryCount).toBe(1);

      const second = await getTenant("/tutors");
      expect(second?.status).toBe(200);
      expect(queryCount).toBe(2);
    } finally {
      vi.stubGlobal("caches", fakeCaches);
    }
  });

  it("round-6: caches.default disabled (dispatch untrusted mode) — open() is what the code uses", async () => {
    // The production runtime disables `caches.default` but still gives
    // each Worker its own isolated cache via `caches.open`. The stub
    // below models that exactly: `default` is explicitly undefined.
    const openSpy = vi.fn(async (name: string) => {
      expect(name).toBe(EDGE_CACHE_NAME);
      return fakeCache;
    });
    vi.stubGlobal("caches", { default: undefined, open: openSpy });
    try {
      const first = await getTenant("/tutors");
      expect(first?.status).toBe(200);
      expect(first?.headers.get("x-bw-cache")).toBe("MISS");
      expect(openSpy).toHaveBeenCalled();

      const second = await getTenant("/tutors");
      expect(second?.headers.get("x-bw-cache")).toBe("HIT");
      expect(queryCount).toBe(1);
    } finally {
      vi.stubGlobal("caches", fakeCaches);
    }
  });

  it("round-6: caches.open throwing degrades gracefully (no header, still correct)", async () => {
    vi.stubGlobal("caches", {
      open: async () => {
        throw new Error("Cache API unavailable");
      },
    });
    try {
      const first = await getTenant("/tutors");
      expect(first?.status).toBe(200);
      expect(first?.headers.get("x-bw-cache")).toBeNull();
      expect(queryCount).toBe(1);

      const second = await getTenant("/tutors");
      expect(second?.status).toBe(200);
      expect(queryCount).toBe(2);
    } finally {
      vi.stubGlobal("caches", fakeCaches);
    }
  });

  it("loadSite no longer memoizes: the second call re-queries (the edge cache is the caching layer now)", async () => {
    const first = await loadSite("proj-1");
    expect(first?.slug).toBe("tutorsphere");
    // Cold path: project row + configs + site_files = 3 queries.
    // loadSite(projectId) is unchanged by round 7 — its two reads
    // already run in parallel as one batch; only the slug load in
    // resolveSite collapsed to a single query.
    expect(queryCount).toBe(3);

    const second = await loadSite("proj-1");
    expect(second?.slug).toBe("tutorsphere");
    expect(second).not.toBe(first);
    expect(queryCount).toBe(6);
  });

  it("round-7: a cold page load costs exactly one DB round-trip", async () => {
    const res = await getTenant("/tutors");
    expect(res?.status).toBe(200);
    expect(res?.headers.get("x-bw-cache")).toBe("MISS");
    // One embedded select (project + configs + files), not the old
    // slug lookup followed by configs + file tree.
    expect(queryCount).toBe(1);
    expect(selectLog.some((s) => s.includes("project_configs(key, value)"))).toBe(true);
    expect(selectLog.some((s) => s.includes("site_files(path, content)"))).toBe(true);
    expect(selectLog.filter((s) => s.includes("project_configs"))).toHaveLength(1);
  });

  it("round-7: the single-query load still serves every file of the site", async () => {
    const home = await getTenant("/");
    expect(home?.status).toBe(200);
    expect(await home?.text()).toContain("home");
    expect(queryCount).toBe(1);
    const tutors = await getTenant("/tutors");
    expect(tutors?.status).toBe(200);
    expect(queryCount).toBe(2);
    const css = await getTenant("/css/styles.css");
    expect(css?.status).toBe(200);
    expect(queryCount).toBe(3);
  });

  it("round-7: x-bw-db-ms reports the database time on a miss", async () => {
    const res = await getTenant("/tutors");
    expect(res?.status).toBe(200);
    expect(res?.headers.get("x-bw-db-ms")).toMatch(/^\d+$/);
    // A cache hit did no DB work, so it carries no db-ms number.
    const hit = await getTenant("/tutors");
    expect(hit?.headers.get("x-bw-cache")).toBe("HIT");
    expect(hit?.headers.get("x-bw-db-ms")).toBeNull();
  });

  it("round-7: loadSiteBySlug returns the full record in one query", async () => {
    const site = await loadSiteBySlug("tutorsphere");
    expect(site?.slug).toBe("tutorsphere");
    expect(Object.keys(site?.files ?? {})).toHaveLength(5);
    expect(site?.files["/tutors.html"]).toContain("tutors");
    expect(site?.access).toBe("public");
    expect(queryCount).toBe(1);

    expect(await loadSiteBySlug("no-such-site")).toBeNull();
    // Unknown slug: the embedded select misses, then the SUBDOMAIN
    // fallback in resolveSite is not involved here — loadSiteBySlug
    // itself only runs the one select, so the total is 1 + 1.
    expect(queryCount).toBe(2);
  });
});
