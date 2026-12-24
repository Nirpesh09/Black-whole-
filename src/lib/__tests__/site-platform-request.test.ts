import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  APP_ORIGIN_SANDBOX_CSP,
  handleSiteRequest,
  htmlRedirectFor,
  isScriptableContentType,
  routeFor,
  slashRedirectFor,
} from "../site-platform.request.server";
import {
  canonicalRouteFor,
  contentTypeFor,
  pickFile,
  prepareHtml,
  resolveSiteFile,
} from "../site-platform.server";

// Regression tests for the published multi-page bug (2026-12-07): published
// sites served under /p/<slug> rendered as a single srcDoc iframe, so their
// CSS/JS never loaded (unstyled page, no tutor cards) and every inner link
// landed on "Site not found". The fix serves /p/ through the same file-tree
// handler as /s/, so pages, assets and extensionless URLs resolve there.

// ---------------------------------------------------------------------------
// Origin isolation (stored-XSS critical, traced 2026-12-13): user site files
// must never be served on the app origin. The handler tests at the bottom
// of this file run handleSiteRequest against this fake database — "evil"
// claimed the subdomain evil-claimed, "plain-site" never claimed one, and
// "secret-site" is password-gated. File bodies carry markers so a test can
// prove no user bytes leak into an app-origin response.
// ---------------------------------------------------------------------------

type Row = Record<string, unknown>;

const EVIL_MARKER = "EVIL_USER_SCRIPT_MARKER";
const SECRET_MARKER = "SECRET_USER_PAGE_MARKER";
const UNLOCK_PASSWORD = "open-sesame";
const PASSWORD_HASH = `v1:testsalt:${createHash("sha256")
  .update(`testsalt:${UNLOCK_PASSWORD}`)
  .digest("hex")}`;

const PROJECT_ROWS: Row[] = [
  { id: "proj-evil", name: "Evil", slug: "evil", user_id: "u1", published: true },
  { id: "proj-plain", name: "Plain Site", slug: "plain-site", user_id: "u1", published: true },
  { id: "proj-secret", name: "Secret Site", slug: "secret-site", user_id: "u1", published: true },
];

const CONFIG_ROWS: Row[] = [
  { key: "ACCESS", value: "public", project_id: "proj-evil" },
  { key: "SUBDOMAIN", value: "evil-claimed", project_id: "proj-evil" },
  { key: "ACCESS", value: "public", project_id: "proj-plain" },
  { key: "ACCESS", value: "password", project_id: "proj-secret" },
  { key: "PASSWORD_HASH", value: PASSWORD_HASH, project_id: "proj-secret" },
];

const FILE_ROWS: Row[] = [
  {
    path: "/index.html",
    content: `<html><head></head><body><script>/* ${EVIL_MARKER} */</script>evil home</body></html>`,
    project_id: "proj-evil",
  },
  {
    path: "/page.html",
    content: `<html><head></head><body>${EVIL_MARKER} page</body></html>`,
    project_id: "proj-evil",
  },
  {
    path: "/logo.svg",
    content: `<svg xmlns="http://www.w3.org/2000/svg"><script>/* ${EVIL_MARKER} */</script></svg>`,
    project_id: "proj-evil",
  },
  {
    path: "/feed.xml",
    content: `<?xml version="1.0"?><feed><!-- ${EVIL_MARKER} --></feed>`,
    project_id: "proj-evil",
  },
  {
    path: "/index.html",
    content: "<html><head></head><body>plain home</body></html>",
    project_id: "proj-plain",
  },
  {
    path: "/page.html",
    content: "<html><head></head><body>plain page</body></html>",
    project_id: "proj-plain",
  },
  {
    path: "/index.html",
    content: `<html><head></head><body>${SECRET_MARKER}</body></html>`,
    project_id: "proj-secret",
  },
];

const submissions: Row[] = [];

class FakeQuery {
  private table: string;
  private filters: Array<(row: Row) => boolean> = [];

  constructor(table: string) {
    this.table = table;
  }

  select(): this {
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

  insert(row: Row): Promise<{ error: null }> {
    if (this.table === "site_submissions") submissions.push(row);
    return Promise.resolve({ error: null });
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
    const row = this.rows()[0] ?? null;
    if (row && this.table === "projects") {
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
    return Promise.resolve({ data: this.rows() }).then(resolve, reject);
  }
}

const fakeDb = {
  from: (table: string) => new FakeQuery(table),
};

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: fakeDb,
}));

// The password gate needs a server secret; the test sets one.
process.env.SITE_GATE_SECRET = "test-gate-secret";

const APP_HOST = "blackwhole.online";

function route(pathname: string, host = APP_HOST) {
  return routeFor(new URL(`https://${host}${pathname}`), host);
}

const TUTOR_FILES: Record<string, string> = {
  "/index.html": "<h1>Find your school tutor in minutes</h1>",
  "/tutors.html": "<h1>All tutors</h1>",
  "/tutor-profile.html": "<h1>Tutor profile</h1>",
  "/css/styles.css": "body { color: red; }",
  "/js/data.js": "window.TUTORS = [];",
  "/js/app.js": "console.log('app');",
};

describe("routeFor — /p/ published sites", () => {
  it("routes the /p/ home page to the site's index", () => {
    expect(route("/p/tutorsphere/")).toEqual({
      kind: "path",
      slug: "tutorsphere",
      path: "/",
      base: "/p/tutorsphere/",
    });
    expect(route("/p/tutorsphere")).toEqual({
      kind: "path",
      slug: "tutorsphere",
      path: "/",
      base: "/p/tutorsphere/",
    });
  });

  it("routes /p/ inner pages and assets to the site's files", () => {
    expect(route("/p/tutorsphere/tutors")).toEqual({
      kind: "path",
      slug: "tutorsphere",
      path: "/tutors",
      base: "/p/tutorsphere/",
    });
    expect(route("/p/tutorsphere/tutors.html")).toEqual({
      kind: "path",
      slug: "tutorsphere",
      path: "/tutors.html",
      base: "/p/tutorsphere/",
    });
    expect(route("/p/tutorsphere/css/styles.css")).toEqual({
      kind: "path",
      slug: "tutorsphere",
      path: "/css/styles.css",
      base: "/p/tutorsphere/",
    });
    expect(route("/p/tutorsphere/js/data.js")).toEqual({
      kind: "path",
      slug: "tutorsphere",
      path: "/js/data.js",
      base: "/p/tutorsphere/",
    });
  });

  it("lowercases the slug", () => {
    expect(route("/p/TutorSphere/tutors")).toEqual({
      kind: "path",
      slug: "tutorsphere",
      path: "/tutors",
      base: "/p/tutorsphere/",
    });
  });

  it("leaves bare /p, /p/ and empty slugs to the app", () => {
    expect(route("/p")).toBeNull();
    expect(route("/p/")).toBeNull();
    expect(route("/p//tutors")).toBeNull();
  });

  it("still routes an unknown /p/ slug (the handler 404s it downstream)", () => {
    expect(route("/p/no-such-site/tutors")).toEqual({
      kind: "path",
      slug: "no-such-site",
      path: "/tutors",
      base: "/p/no-such-site/",
    });
  });

  it("keeps /s/ working exactly as before", () => {
    expect(route("/s/tutorsphere/")).toEqual({
      kind: "path",
      slug: "tutorsphere",
      path: "/",
      base: "/s/tutorsphere/",
    });
    expect(route("/s/tutorsphere/tutors")).toEqual({
      kind: "path",
      slug: "tutorsphere",
      path: "/tutors",
      base: "/s/tutorsphere/",
    });
    expect(route("/s")).toBeNull();
  });

  it("keeps tenant subdomains and custom domains on the tenant route", () => {
    expect(route("/tutors", "tutorsphere.blackwhole.online")).toEqual({
      kind: "tenant",
      slugHint: null,
      path: "/tutors",
      base: "/",
    });
    expect(route("/tutors", "example.com")).toEqual({
      kind: "tenant",
      slugHint: null,
      path: "/tutors",
      base: "/",
    });
  });

  it("leaves app routes alone", () => {
    expect(route("/")).toBeNull();
    expect(route("/dashboard")).toBeNull();
    expect(route("/api/preview/abc")).toBeNull();
  });
});

describe("slashRedirectFor — bare slug roots redirect to the slashed form", () => {
  // Regression (2026-12-08 live check): /p/tutorsphere and /p/tutor-market
  // without a trailing slash rendered unstyled with no featured tutor cards,
  // and every nav link escaped the slug (/p/tutors.html, /p/pricing.html …),
  // because relative links/assets resolve against /p/ instead of
  // /p/<slug>/. The same URLs with a trailing slash rendered fully styled.
  function redirect(pathname: string, host = APP_HOST) {
    const r = route(pathname, host);
    if (!r) return null;
    return slashRedirectFor(r, new URL(`https://${host}${pathname}`));
  }

  it("redirects a bare /p/ slug root to the slashed root", () => {
    expect(redirect("/p/tutorsphere")).toBe("/p/tutorsphere/");
    expect(redirect("/p/tutor-market")).toBe("/p/tutor-market/");
  });

  it("preserves the query string on the redirect", () => {
    expect(redirect("/p/tutorsphere?fresh=true&diag=true")).toBe(
      "/p/tutorsphere/?fresh=true&diag=true",
    );
  });

  it("does not redirect the slashed root", () => {
    expect(redirect("/p/tutorsphere/")).toBeNull();
    expect(redirect("/p/tutorsphere/?fresh=true")).toBeNull();
  });

  it("does not redirect inner pages or assets", () => {
    expect(redirect("/p/tutorsphere/tutors")).toBeNull();
    expect(redirect("/p/tutorsphere/tutors.html")).toBeNull();
    expect(redirect("/p/tutorsphere/pricing")).toBeNull();
    expect(redirect("/p/tutorsphere/css/styles.css")).toBeNull();
    expect(redirect("/p/tutorsphere/js/data.js")).toBeNull();
  });

  it("redirects a bare /s/ slug root the same way", () => {
    expect(redirect("/s/tutorsphere")).toBe("/s/tutorsphere/");
    expect(redirect("/s/tutorsphere/")).toBeNull();
    expect(redirect("/s/tutorsphere/tutors")).toBeNull();
  });

  it("does not redirect tenant roots", () => {
    expect(redirect("/tutors", "tutorsphere.blackwhole.online")).toBeNull();
    expect(redirect("/", "tutorsphere.blackwhole.online")).toBeNull();
  });

  it("returns null when there is no site route at all", () => {
    expect(redirect("/p")).toBeNull();
    expect(redirect("/dashboard")).toBeNull();
  });
});

describe("contentTypeFor — the values the preview route branches on", () => {
  it("returns text/html for pages and text/css for stylesheets", () => {
    expect(contentTypeFor("/tutors.html").startsWith("text/html")).toBe(true);
    expect(contentTypeFor("/css/styles.css").startsWith("text/css")).toBe(true);
    expect(contentTypeFor("/js/data.js")).toBe("text/javascript; charset=utf-8");
    expect(contentTypeFor("/assets/og-card.svg")).toBe("image/svg+xml");
  });
});

describe("pickFile — extensionless inner pages resolve", () => {
  it("serves the index for /", () => {
    expect(pickFile(TUTOR_FILES, "/")).toBe(TUTOR_FILES["/index.html"]);
  });

  it("resolves /tutors to /tutors.html", () => {
    expect(pickFile(TUTOR_FILES, "/tutors")).toBe(TUTOR_FILES["/tutors.html"]);
    expect(pickFile(TUTOR_FILES, "/tutor-profile")).toBe(TUTOR_FILES["/tutor-profile.html"]);
  });

  it("serves exact asset paths", () => {
    expect(pickFile(TUTOR_FILES, "/css/styles.css")).toBe("body { color: red; }");
    expect(pickFile(TUTOR_FILES, "/js/data.js")).toBe("window.TUTORS = [];");
  });

  it("returns null for a page that does not exist", () => {
    expect(pickFile(TUTOR_FILES, "/nope")).toBeNull();
    expect(pickFile(TUTOR_FILES, "/css/missing.css")).toBeNull();
  });
});

describe("prepareHtml — /p/ base rewriting", () => {
  const html = `<!DOCTYPE html><html><head><title>T</title><link rel="stylesheet" href="/css/styles.css"></head><body><a href="/tutors.html">Tutors</a><a href="tutors.html">Relative</a><a href="https://example.com/x">External</a><script src="/js/data.js"></script></body></html>`;
  const out = prepareHtml(html, {
    base: "/p/tutorsphere/",
    slug: "tutorsphere",
    filePath: "/index.html",
  });

  it("prefixes root-relative asset and page links with the /p/ base", () => {
    expect(out).toContain('href="/p/tutorsphere/css/styles.css"');
    expect(out).toContain('href="/p/tutorsphere/tutors.html"');
    expect(out).toContain('src="/p/tutorsphere/js/data.js"');
  });

  it("leaves relative links and external URLs alone", () => {
    expect(out).toContain('href="tutors.html"');
    expect(out).toContain('href="https://example.com/x"');
  });

  it("injects the /p/ base tag so agent JS can build absolute links", () => {
    expect(out).toContain(
      '<base data-bw-base="/p/tutorsphere/" data-bw-slug="tutorsphere" data-bw-file="/index.html">',
    );
  });

  it("points data-bw-form submissions at the /p/ platform handler", () => {
    const formHtml = `<html><head></head><body><form data-bw-form="contact" action="/thanks"><input name="n"></form></body></html>`;
    const formOut = prepareHtml(formHtml, {
      base: "/p/tutorsphere/",
      slug: "tutorsphere",
      filePath: "/index.html",
    });
    expect(formOut).toContain('action="/p/tutorsphere/__bw/submit?form=contact"');
  });
});

describe("pickFile — pages/ layout", () => {
  // Regression (2026-12-08): the agent wrote every page flat at the root
  // with no folders and no shared context. New builds organise pages
  // under pages/ — the server must resolve clean routes to those files.
  const PAGES_FILES: Record<string, string> = {
    "/index.html": "home",
    "/pages/tutors.html": "tutors",
    "/pages/guide/intro.html": "intro",
    "/css/styles.css": "css",
  };

  it("resolves /tutors to /pages/tutors.html", () => {
    expect(pickFile(PAGES_FILES, "/tutors")).toBe("tutors");
    expect(pickFile(PAGES_FILES, "/guide/intro")).toBe("intro");
  });

  it("still prefers a flat file when both exist", () => {
    const both = { ...PAGES_FILES, "/tutors.html": "flat tutors" };
    expect(pickFile(both, "/tutors")).toBe("flat tutors");
  });

  it("resolves the file's own /pages/ path directly", () => {
    expect(pickFile(PAGES_FILES, "/pages/tutors.html")).toBe("tutors");
    expect(pickFile(PAGES_FILES, "/pages/guide/intro.html")).toBe("intro");
  });
});

describe("canonicalRouteFor + resolveSiteFile", () => {
  const FILES: Record<string, string> = {
    "/index.html": "home",
    "/tutors.html": "flat tutors",
    "/pages/pricing.html": "pricing",
    "/pages/guide/intro.html": "intro",
    "/404.html": "nf",
    "/css/styles.css": "css",
    "/js/data.js": "data",
  };

  it("maps files to clean routes", () => {
    expect(canonicalRouteFor("/index.html")).toBe("/");
    expect(canonicalRouteFor("/tutors.html")).toBe("/tutors");
    expect(canonicalRouteFor("/pages/pricing.html")).toBe("/pricing");
    expect(canonicalRouteFor("/pages/guide/intro.html")).toBe("/guide/intro");
    expect(canonicalRouteFor("/404.html")).toBeNull();
    expect(canonicalRouteFor("/css/styles.css")).toBeNull();
    expect(canonicalRouteFor("/js/data.js")).toBeNull();
  });

  it("resolves clean, .html and pages/ links to the same file", () => {
    expect(resolveSiteFile(FILES, "/index.html", "tutors")).toEqual({
      file: "/tutors.html",
      query: "",
      hash: "",
    });
    expect(resolveSiteFile(FILES, "/index.html", "tutors.html")).toEqual({
      file: "/tutors.html",
      query: "",
      hash: "",
    });
    expect(resolveSiteFile(FILES, "/index.html", "/pricing")).toEqual({
      file: "/pages/pricing.html",
      query: "",
      hash: "",
    });
    expect(resolveSiteFile(FILES, "/pages/guide/intro.html", "../pricing.html")).toEqual({
      file: "/pages/pricing.html",
      query: "",
      hash: "",
    });
    expect(resolveSiteFile(FILES, "/index.html", "/")).toEqual({
      file: "/index.html",
      query: "",
      hash: "",
    });
  });

  it("preserves query and hash", () => {
    expect(resolveSiteFile(FILES, "/index.html", "tutors?subject=Mathematics#list")).toEqual({
      file: "/tutors.html",
      query: "?subject=Mathematics",
      hash: "#list",
    });
  });

  it("returns null for external, fragment-only and missing links", () => {
    expect(resolveSiteFile(FILES, "/index.html", "https://example.com/x")).toBeNull();
    expect(resolveSiteFile(FILES, "/index.html", "#top")).toBeNull();
    expect(resolveSiteFile(FILES, "/index.html", "mailto:a@b.com")).toBeNull();
    expect(resolveSiteFile(FILES, "/index.html", "nope")).toBeNull();
    expect(resolveSiteFile(FILES, "/index.html", "")).toBeNull();
  });
});

describe("htmlRedirectFor — .html addresses redirect to clean routes", () => {
  // Regression (2026-12-08): clicking "Find tutors" landed the address bar
  // on /p/tutorsphere/tutors.html. A pasted or bookmarked .html address
  // must land on the clean route instead.
  const FILES: Record<string, string> = {
    "/index.html": "home",
    "/pages/tutors.html": "tutors",
    "/pages/pricing.html": "pricing",
    "/pages/guide/intro.html": "intro",
    "/404.html": "nf",
    "/css/styles.css": "css",
  };

  function redirect(pathname: string, host = APP_HOST) {
    const r = route(pathname, host);
    if (!r) return null;
    return htmlRedirectFor(r, new URL(`https://${host}${pathname}`), FILES);
  }

  it("redirects /tutors.html to /tutors", () => {
    expect(redirect("/p/tutorsphere/tutors.html")).toBe("/p/tutorsphere/tutors");
    expect(redirect("/p/tutorsphere/pricing.html")).toBe("/p/tutorsphere/pricing");
    expect(redirect("/p/tutorsphere/guide/intro.html")).toBe("/p/tutorsphere/guide/intro");
  });

  it("redirects the file's own /pages/ path to the clean route", () => {
    expect(redirect("/p/tutorsphere/pages/tutors.html")).toBe("/p/tutorsphere/tutors");
  });

  it("redirects /index.html to the slashed root", () => {
    expect(redirect("/p/tutorsphere/index.html")).toBe("/p/tutorsphere/");
  });

  it("preserves the query string", () => {
    expect(redirect("/p/tutorsphere/tutors.html?subject=Mathematics")).toBe(
      "/p/tutorsphere/tutors?subject=Mathematics",
    );
  });

  it("does not redirect clean routes, assets or the 404 page", () => {
    expect(redirect("/p/tutorsphere/tutors")).toBeNull();
    expect(redirect("/p/tutorsphere/css/styles.css")).toBeNull();
    expect(redirect("/p/tutorsphere/404.html")).toBeNull();
  });

  it("does not redirect a .html URL with no file behind it", () => {
    expect(redirect("/p/tutorsphere/nope.html")).toBeNull();
  });

  it("redirects on tenant hosts too", () => {
    expect(redirect("/tutors.html", "tutorsphere.blackwhole.online")).toBe("/tutors");
    expect(redirect("/index.html", "tutorsphere.blackwhole.online")).toBe("/");
  });
});

describe("prepareHtml — clean routes and nav shim (files known)", () => {
  const FILES: Record<string, string> = {
    "/index.html": "",
    "/pages/tutors.html": "",
    "/pages/pricing.html": "",
    "/pages/guide/intro.html": "",
    "/css/styles.css": "",
    "/js/data.js": "",
    "/js/app.js": "",
    "/assets/og-card.svg": "",
  };
  const base = "/p/tutorsphere/";
  const opts = { base, slug: "tutorsphere", filePath: "/index.html", files: FILES };

  it("rewrites page links to clean routes", () => {
    const html = `<html><head></head><body><a href="tutors.html">T</a><a href="/pricing.html">P</a><a href="pages/guide/intro.html">G</a><a href="index.html">H</a></body></html>`;
    const out = prepareHtml(html, opts);
    expect(out).toContain('href="/p/tutorsphere/tutors"');
    expect(out).toContain('href="/p/tutorsphere/pricing"');
    expect(out).toContain('href="/p/tutorsphere/guide/intro"');
    expect(out).toContain('href="/p/tutorsphere/"');
    expect(out).not.toContain('href="tutors.html"');
    expect(out).not.toContain('href="/pricing.html"');
    expect(out).not.toContain('href="pages/guide/intro.html"');
  });

  it("preserves query strings and fragments on clean links", () => {
    const html = `<html><head></head><body><a href="tutors.html?subject=Mathematics#list">M</a></body></html>`;
    const out = prepareHtml(html, opts);
    expect(out).toContain('href="/p/tutorsphere/tutors?subject=Mathematics#list"');
  });

  it("leaves external, fragment-only and unresolvable links alone", () => {
    const html = `<html><head></head><body><a href="https://example.com/x">E</a><a href="#top">T</a><a href="nope.html">N</a></body></html>`;
    const out = prepareHtml(html, opts);
    expect(out).toContain('href="https://example.com/x"');
    expect(out).toContain('href="#top"');
    expect(out).toContain('href="nope.html"');
  });

  it("rewrites relative asset URLs against the page's file directory", () => {
    const page = `<html><head><link rel="stylesheet" href="../css/styles.css"></head><body><img src="../assets/og-card.svg"><script src="../js/app.js"></script></body></html>`;
    const out = prepareHtml(page, { ...opts, filePath: "/pages/tutors.html" });
    expect(out).toContain('href="/p/tutorsphere/css/styles.css"');
    expect(out).toContain('src="/p/tutorsphere/assets/og-card.svg"');
    expect(out).toContain('src="/p/tutorsphere/js/app.js"');
  });

  it("rewrites relative asset URLs from a nested page", () => {
    const page = `<html><head><link rel="stylesheet" href="../../css/styles.css"></head><body></body></html>`;
    const out = prepareHtml(page, { ...opts, filePath: "/pages/guide/intro.html" });
    expect(out).toContain('href="/p/tutorsphere/css/styles.css"');
  });

  it("injects the nav shim with the site base as its scope", () => {
    const out = prepareHtml(`<html><head></head><body>hi</body></html>`, opts);
    expect(out).toContain("data-bw-nav");
    expect(out).toContain('data-bw-nav-scope="/p/tutorsphere/"');
  });

  it("does not inject the shim into the password gate", () => {
    const out = prepareHtml(`<html><head></head><body>gate</body></html>`, {
      ...opts,
      isPasswordGate: true,
    });
    expect(out).not.toContain("data-bw-nav");
  });
});

describe("origin isolation — path aliases redirect to the subdomain (2026-12-13 XSS)", () => {
  const apex = (path: string, init?: RequestInit) =>
    handleSiteRequest(new Request(`https://${APP_HOST}${path}`, init));

  it("301s GET /p/<slug>/ to the claimed subdomain, never serving the files", async () => {
    const res = await apex("/p/evil/");
    expect(res?.status).toBe(301);
    expect(res?.headers.get("location")).toBe("https://evil-claimed.blackwhole.online/");
    expect(res?.headers.get("x-robots-tag")).toBe("noindex, follow");
    expect(await res?.text()).not.toContain(EVIL_MARKER);
  });

  it("301s GET /s/<slug>/page with path and query preserved (slug fallback)", async () => {
    const res = await apex("/s/plain-site/page?ref=share&x=1");
    expect(res?.status).toBe(301);
    expect(res?.headers.get("location")).toBe(
      "https://plain-site.blackwhole.online/page?ref=share&x=1",
    );
  });

  it("301s the bare /p/<slug> straight to the subdomain root in one hop", async () => {
    const res = await apex("/p/evil?fresh=true");
    expect(res?.status).toBe(301);
    expect(res?.headers.get("location")).toBe("https://evil-claimed.blackwhole.online/?fresh=true");
  });

  it("redirects on every reserved app host: www, app and localhost dev", async () => {
    for (const url of [
      "https://www.blackwhole.online/p/plain-site/",
      "https://app.blackwhole.online/s/plain-site/page",
      "http://localhost:5173/p/plain-site/page",
    ]) {
      const res = await handleSiteRequest(new Request(url));
      expect(res?.status, url).toBe(301);
      expect(res?.headers.get("location"), url).toContain("https://plain-site.blackwhole.online/");
    }
    const head = await apex("/p/evil/", { method: "HEAD" });
    expect(head?.status).toBe(301);
    expect(head?.headers.get("location")).toBe("https://evil-claimed.blackwhole.online/");
  });

  it("falls through to the app for an unknown slug, slashed or bare", async () => {
    expect(await apex("/p/no-such-site/")).toBeNull();
    expect(await apex("/p/no-such-site/page")).toBeNull();
    expect(await apex("/s/no-such-site")).toBeNull();
  });

  it("never returns user file bytes on the app origin (HTML, SVG, XML, assets)", async () => {
    for (const path of [
      "/p/evil/",
      "/p/evil/page",
      "/p/evil/page.html",
      "/p/evil/logo.svg",
      "/p/evil/feed.xml",
    ]) {
      const res = await apex(path);
      expect(res?.status, path).toBe(301);
      expect(await res?.text(), path).not.toContain(EVIL_MARKER);
    }
  });

  it("still serves the site on its tenant host, with no sandbox CSP", async () => {
    const res = await handleSiteRequest(new Request("https://evil-claimed.blackwhole.online/"));
    expect(res?.status).toBe(200);
    expect(await res?.text()).toContain(EVIL_MARKER);
    expect(res?.headers.get("content-security-policy")).toBeNull();
    expect(res?.headers.get("x-robots-tag")).toBe("noindex, follow");

    const svg = await handleSiteRequest(
      new Request("https://evil-claimed.blackwhole.online/logo.svg"),
    );
    expect(svg?.status).toBe(200);
    expect(svg?.headers.get("content-type")).toContain("image/svg+xml");
    expect(svg?.headers.get("content-security-policy")).toBeNull();
  });

  it("keeps POST __bw/submit on the app origin (JSON, no user bytes)", async () => {
    const before = submissions.length;
    const res = await apex("/p/evil/__bw/submit?form=contact", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ name: "Visitor", message: "hi" }),
    });
    expect(res?.status).toBe(200);
    expect(await res?.json()).toEqual({ ok: true });
    expect(submissions.length).toBe(before + 1);
  });

  it("sandboxes the platform thank-you page served after a form POST", async () => {
    const res = await apex("/p/evil/__bw/submit?form=contact", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "text/html",
      },
      body: "name=Visitor",
    });
    expect(res?.status).toBe(200);
    expect(res?.headers.get("content-security-policy")).toBe(APP_ORIGIN_SANDBOX_CSP);
    const body = await res?.text();
    expect(body).toContain("Message sent");
    expect(body).not.toContain(EVIL_MARKER);
  });

  it("308s every other non-GET/HEAD path-alias request to the tenant address", async () => {
    const post = await apex("/p/evil/page", { method: "POST", body: "x=1" });
    expect(post?.status).toBe(308);
    expect(post?.headers.get("location")).toBe("https://evil-claimed.blackwhole.online/page");
    expect(await post?.text()).not.toContain(EVIL_MARKER);

    const put = await apex("/p/evil/logo.svg", { method: "PUT", body: "<svg/>" });
    expect(put?.status).toBe(308);
    expect(put?.headers.get("location")).toBe("https://evil-claimed.blackwhole.online/logo.svg");

    const barePost = await apex("/p/evil", { method: "POST", body: "x=1" });
    expect(barePost?.status).toBe(308);
    expect(barePost?.headers.get("location")).toBe("https://evil-claimed.blackwhole.online/");
  });

  it("keeps a missing password locked on page, unlock and form requests", async () => {
    const hash = CONFIG_ROWS.find((row) => row.key === "PASSWORD_HASH")!;
    const previous = hash.value;
    hash.value = null;
    try {
      const tenant = (path: string, init?: RequestInit) =>
        handleSiteRequest(new Request(`https://secret-site.blackwhole.online${path}`, init));
      const response = await tenant("/");
      expect(response?.status).toBe(401);
      expect(await response?.text()).not.toContain(SECRET_MARKER);
      const unlock = await tenant("/__bw/unlock", { method: "POST" });
      expect(unlock?.status).toBe(403);
      expect(unlock?.headers.get("set-cookie")).toBeNull();
      expect((await tenant("/__bw/submit", { method: "POST" }))?.status).toBe(403);
    } finally {
      hash.value = previous;
    }
  });

  it("password sites: apex redirects, tenant gate unlocks with its cookie", async () => {
    const redirect = await apex("/p/secret-site/");
    expect(redirect?.status).toBe(301);
    expect(redirect?.headers.get("location")).toBe("https://secret-site.blackwhole.online/");

    const tenant = (path: string, init?: RequestInit) =>
      handleSiteRequest(new Request(`https://secret-site.blackwhole.online${path}`, init));

    const gated = await tenant("/");
    expect(gated?.status).toBe(401);
    expect(gated?.headers.get("content-security-policy")).toBeNull();
    expect(await gated?.text()).not.toContain(SECRET_MARKER);

    const wrong = await tenant("/__bw/unlock", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "password=nope",
    });
    expect(wrong?.status).toBe(401);

    const unlocked = await tenant("/__bw/unlock", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: `password=${UNLOCK_PASSWORD}`,
    });
    expect(unlocked?.status).toBe(303);
    const cookie = unlocked?.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("bw_site_secret-site=");

    const served = await tenant("/", { headers: { cookie: cookie.split(";")[0] } });
    expect(served?.status).toBe(200);
    expect(await served?.text()).toContain(SECRET_MARKER);
    expect(served?.headers.get("content-security-policy")).toBeNull();
  });

  it("sandboxes the password gate when a wrong unlock POST lands on the apex", async () => {
    const res = await apex("/p/secret-site/__bw/unlock", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "password=nope",
    });
    expect(res?.status).toBe(401);
    expect(res?.headers.get("content-security-policy")).toBe(APP_ORIGIN_SANDBOX_CSP);
    expect(await res?.text()).not.toContain(SECRET_MARKER);
  });

  it("classifies script-bearing asset types for the defence-in-depth CSP", () => {
    expect(isScriptableContentType("image/svg+xml")).toBe(true);
    expect(isScriptableContentType("application/xml; charset=utf-8")).toBe(true);
    expect(isScriptableContentType("text/css; charset=utf-8")).toBe(false);
    expect(isScriptableContentType("text/javascript; charset=utf-8")).toBe(false);
    expect(isScriptableContentType("image/png")).toBe(false);
  });
});
