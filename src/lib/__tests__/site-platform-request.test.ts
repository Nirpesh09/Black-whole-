import { describe, expect, it } from "vitest";
import { routeFor, slashRedirectFor } from "../site-platform.request.server";
import { contentTypeFor, pickFile, prepareHtml } from "../site-platform.server";

// Regression tests for the published multi-page bug (2026-12-07): published
// sites served under /p/<slug> rendered as a single srcDoc iframe, so their
// CSS/JS never loaded (unstyled page, no tutor cards) and every inner link
// landed on "Site not found". The fix serves /p/ through the same file-tree
// handler as /s/, so pages, assets and extensionless URLs resolve there.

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
  const out = prepareHtml(html, { base: "/p/tutorsphere/", slug: "tutorsphere", filePath: "/index.html" });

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
