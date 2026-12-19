import { describe, expect, it } from "vitest";
import {
  buildPreviewPageUrl,
  cleanPreviewPage,
  inlinePreviewAssets,
  previewResponseHeaders,
  resolvePreviewPage,
  rewriteCssUrls,
  rewritePreviewLinks,
} from "../preview-links";

// Regression tests for the workspace preview "Bad request" (2026-12-07):
// the preview iframe loads /api/preview/<uuid>?u=...&t=..., and a relative
// link inside it navigates the iframe to /api/preview/<page> — not a project
// id — so the route answers 400 "Bad request" and the token is lost too.
// Links are rewritten to preview URLs that keep the token and name the
// target page (?page=...), so inner navigation stays inside the preview.

const PROJECT_ID = "e29450d7-fa8f-4755-9c9b-46b51a44693b";
const USER_ID = "user-0000-0000-0000-000000000001";
const TOKEN = "1790000000000.abcDEF123";

const linkOpts = { projectId: PROJECT_ID, userId: USER_ID, token: TOKEN };

describe("resolvePreviewPage", () => {
  it("resolves a relative page link against the home page", () => {
    expect(resolvePreviewPage("/index.html", "tutors.html")).toEqual({
      path: "/tutors.html",
      hash: "",
    });
    expect(resolvePreviewPage("/index.html", "booking.html")).toEqual({
      path: "/booking.html",
      hash: "",
    });
  });

  it("resolves a relative asset link", () => {
    expect(resolvePreviewPage("/index.html", "css/styles.css")).toEqual({
      path: "/css/styles.css",
      hash: "",
    });
    expect(resolvePreviewPage("/tutors.html", "js/data.js")).toEqual({
      path: "/js/data.js",
      hash: "",
    });
  });

  it("resolves root-relative links to the site root", () => {
    expect(resolvePreviewPage("/tutors.html", "/css/styles.css")).toEqual({
      path: "/css/styles.css",
      hash: "",
    });
  });

  it("resolves .. and . segments against the current page's directory", () => {
    expect(resolvePreviewPage("/guide/intro.html", "../css/styles.css")).toEqual({
      path: "/css/styles.css",
      hash: "",
    });
    expect(resolvePreviewPage("/guide/intro.html", "./sibling.html")).toEqual({
      path: "/guide/sibling.html",
      hash: "",
    });
  });

  it("keeps a fragment and drops the original query", () => {
    expect(resolvePreviewPage("/index.html", "tutors.html#top")).toEqual({
      path: "/tutors.html",
      hash: "#top",
    });
    expect(resolvePreviewPage("/index.html", "tutors.html?ref=nav")).toEqual({
      path: "/tutors.html",
      hash: "",
    });
  });

  it("returns null for links that must not be rewritten", () => {
    expect(resolvePreviewPage("/index.html", "https://example.com/x")).toBeNull();
    expect(resolvePreviewPage("/index.html", "//cdn.example.com/x.js")).toBeNull();
    expect(resolvePreviewPage("/index.html", "#section")).toBeNull();
    expect(resolvePreviewPage("/index.html", "data:image/png;base64,AAA")).toBeNull();
    expect(resolvePreviewPage("/index.html", "mailto:a@b.com")).toBeNull();
    expect(resolvePreviewPage("/index.html", "javascript:void(0)")).toBeNull();
    expect(resolvePreviewPage("/index.html", "")).toBeNull();
    expect(resolvePreviewPage("/index.html", "   ")).toBeNull();
  });
});

describe("cleanPreviewPage", () => {
  it("names a page by its route, never its file name", () => {
    expect(cleanPreviewPage("/tutors.html")).toBe("tutors");
    expect(cleanPreviewPage("/pages/tutors.html")).toBe("tutors");
    expect(cleanPreviewPage("/pages/guide/intro.html")).toBe("guide/intro");
    expect(cleanPreviewPage("tutors.html")).toBe("tutors");
  });

  it("maps the home page to no page param", () => {
    expect(cleanPreviewPage("/index.html")).toBe("");
    expect(cleanPreviewPage("/pages/index.html")).toBe("");
  });

  it("leaves assets and the 404 page alone", () => {
    expect(cleanPreviewPage("/css/styles.css")).toBe("css/styles.css");
    expect(cleanPreviewPage("/js/data.js")).toBe("js/data.js");
    expect(cleanPreviewPage("/404.html")).toBe("404.html");
  });
});

describe("buildPreviewPageUrl", () => {
  it("builds a token-carrying URL naming the page by its clean route", () => {
    expect(buildPreviewPageUrl({ ...linkOpts, page: "/tutors.html" })).toBe(
      `/api/preview/${PROJECT_ID}?u=${USER_ID}&t=${TOKEN}&page=tutors`,
    );
    expect(buildPreviewPageUrl({ ...linkOpts, page: "/pages/pricing.html" })).toBe(
      `/api/preview/${PROJECT_ID}?u=${USER_ID}&t=${TOKEN}&page=pricing`,
    );
  });

  it("omits the page param for the home page", () => {
    expect(buildPreviewPageUrl({ ...linkOpts, page: "/index.html" })).toBe(
      `/api/preview/${PROJECT_ID}?u=${USER_ID}&t=${TOKEN}`,
    );
  });

  it("accepts a page without a leading slash", () => {
    expect(buildPreviewPageUrl({ ...linkOpts, page: "css/styles.css" })).toContain(
      "page=css%2Fstyles.css",
    );
  });

  it("keeps X-Ray mode on across navigation", () => {
    expect(buildPreviewPageUrl({ ...linkOpts, page: "/tutors.html", xray: true })).toContain(
      "&xray=1",
    );
  });
});

describe("rewritePreviewLinks", () => {
  const homeHtml = `<!DOCTYPE html><html><head><link rel="stylesheet" href="css/styles.css"></head><body><a href="tutors.html">Find tutors</a><a href="/pricing.html">Pricing</a><a href="tutors.html#list">List</a><a href="https://example.com">External</a><a href="#top">Top</a><img src="assets/og-card.svg" srcset="assets/og-card.svg 1x, assets/og-card@2x.svg 2x"><script src="js/data.js"></script><form action="booking.html" method="post"></form><base href="/"></body></html>`;
  const out = rewritePreviewLinks(homeHtml, { ...linkOpts, currentPage: "/index.html" });
  const pageUrl = (page: string) =>
    `/api/preview/${PROJECT_ID}?u=${USER_ID}&t=${TOKEN}&page=${page}`;

  it("rewrites page, asset and script links to token-carrying preview URLs", () => {
    expect(out).toContain(`href="${pageUrl("tutors")}"`);
    expect(out).toContain(`href="${pageUrl("pricing")}"`);
    expect(out).toContain(`href="${pageUrl("css%2Fstyles.css")}"`);
    expect(out).toContain(`src="${pageUrl("assets%2Fog-card.svg")}"`);
    expect(out).toContain(`src="${pageUrl("js%2Fdata.js")}"`);
    expect(out).toContain(`action="${pageUrl("booking")}"`);
  });

  it("preserves fragments on rewritten links", () => {
    expect(out).toContain(`href="${pageUrl("tutors")}#list"`);
  });

  it("rewrites every srcset candidate", () => {
    expect(out).toContain(
      `srcset="${pageUrl("assets%2Fog-card.svg")} 1x, ${pageUrl("assets%2Fog-card%402x.svg")} 2x"`,
    );
  });

  it("leaves external, fragment-only and base links alone", () => {
    expect(out).toContain('href="https://example.com"');
    expect(out).toContain('href="#top"');
    expect(out).toContain('<base href="/">');
  });

  it("resolves links against a sub-page's directory", () => {
    const sub = rewritePreviewLinks('<a href="../css/styles.css">x</a>', {
      ...linkOpts,
      currentPage: "/guide/intro.html",
    });
    expect(sub).toContain(`href="${pageUrl("css%2Fstyles.css")}"`);
  });

  it("does not double-wrap a URL that is already a preview URL", () => {
    const already = `<a href="${pageUrl("tutors")}">x</a>`;
    expect(rewritePreviewLinks(already, { ...linkOpts, currentPage: "/index.html" })).toBe(already);
  });
});

describe("rewriteCssUrls", () => {
  it("rewrites relative url(...) references in a stylesheet", () => {
    const css = `.hero { background-image: url(../assets/bg.png); }\n.icon { background: url('icons/star.svg'); }`;
    const out = rewriteCssUrls(css, { ...linkOpts, currentPage: "/css/styles.css" });
    expect(out).toContain(
      `url(/api/preview/${PROJECT_ID}?u=${USER_ID}&t=${TOKEN}&page=assets%2Fbg.png)`,
    );
    expect(out).toContain(
      `url('/api/preview/${PROJECT_ID}?u=${USER_ID}&t=${TOKEN}&page=css%2Ficons%2Fstar.svg')`,
    );
  });

  it("leaves absolute and data URLs alone", () => {
    const css = `.a { background: url(https://cdn.example.com/bg.png); } .b { background: url(data:image/png;base64,AAA); }`;
    expect(rewriteCssUrls(css, { ...linkOpts, currentPage: "/css/styles.css" })).toBe(css);
  });
});

// Regression tests for the 2026-12-08 round-2 finding: the workspace
// preview iframe is sandboxed without allow-same-origin, so it runs in an
// opaque origin — the nav shim's fetches from that origin are cross-origin
// and are only readable when the response allows origin "null". The
// preview URL is still gated by its signed token.
describe("previewResponseHeaders", () => {
  it("allows the opaque preview origin to read the response", () => {
    const headers = previewResponseHeaders("text/html");
    expect(headers["content-type"]).toBe("text/html");
    expect(headers["access-control-allow-origin"]).toBe("null");
  });

  it("does not cache the preview and keeps it framed only by the app", () => {
    const headers = previewResponseHeaders("text/css");
    expect(headers["cache-control"]).toBe("no-store");
    expect(headers["content-security-policy"]).toBe(
      "frame-ancestors 'self'; sandbox allow-scripts allow-forms allow-modals",
    );
    expect(headers["referrer-policy"]).toBe("no-referrer");
  });

  // Stored-XSS trace 2026-12-13: a signed preview URL opened top-level
  // must not run draft script on the app origin next to the session in
  // localStorage. The CSP sandbox forces an opaque origin wherever the
  // document is opened; tokens match the workspace iframe's sandbox
  // attribute, so in-iframe scripts/forms/modals keep working.
  it("sandboxes the preview document into an opaque origin", () => {
    const csp = previewResponseHeaders("text/html")["content-security-policy"];
    expect(csp).toContain("sandbox allow-scripts allow-forms allow-modals");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).not.toContain("allow-same-origin");
  });

  it("carries the content type through for every asset kind", () => {
    expect(previewResponseHeaders("application/javascript")["content-type"]).toBe(
      "application/javascript",
    );
    expect(previewResponseHeaders("image/svg+xml")["content-type"]).toBe("image/svg+xml");
  });
});

// Regression tests for the 2026-12-08 round-3 preview finding: a
// workspace preview swap rendered the new page unstyled. The home page is
// served from project.preview_html — the merged document assembleHtml
// already inlined — so it never fetches a stylesheet, but inner pages
// (?page=...) were served from raw draft files and relied on a <link>
// fetch. The preview route now inlines inner-page assets the same way,
// so a swapped-in page carries its styling with it.
describe("inlinePreviewAssets", () => {
  const FILES = {
    "/css/styles.css": ":root{--brand:#c2410c}h1{color:var(--brand)}",
    "/js/data.js": "window.SITE_DATA={tutors:[]};",
    "/js/app.js": "window.__appRan=true;",
  };
  const PAGE =
    '<html><head><link rel="stylesheet" href="css/styles.css"></head>' +
    '<body><script src="js/data.js"></script><script src="js/app.js"></script>' +
    '<script src="https://example.com/widget.js"></script></body></html>';

  it("inlines the local stylesheet and scripts, leaving external ones alone", () => {
    const out = inlinePreviewAssets(PAGE, FILES, "/tutors.html");
    expect(out).not.toContain('href="css/styles.css"');
    expect(out).toContain("<style>\n:root{--brand:#c2410c}h1{color:var(--brand)}\n</style>");
    expect(out).not.toContain('src="js/data.js"');
    expect(out).toContain("<script>\nwindow.SITE_DATA={tutors:[]};\n</script>");
    expect(out).toContain("<script>\nwindow.__appRan=true;\n</script>");
    expect(out).toContain('src="https://example.com/widget.js"');
  });

  it("resolves asset hrefs relative to the page's directory (pages/ layout)", () => {
    const out = inlinePreviewAssets(
      '<html><head><link rel="stylesheet" href="../css/styles.css"></head><body></body></html>',
      FILES,
      "/pages/tutors.html",
    );
    expect(out).toContain("--brand");
    expect(out).not.toContain('href="../css/styles.css"');
  });

  it("leaves a reference it cannot resolve for the link rewrite to handle", () => {
    const out = inlinePreviewAssets(
      '<html><head><link rel="stylesheet" href="css/missing.css"></head><body></body></html>',
      FILES,
      "/tutors.html",
    );
    expect(out).toContain('href="css/missing.css"');
  });
});

it("keeps nested preview modules executable without ending the script inside a string", () => {
  const out = inlinePreviewAssets(
    '<script src="../walk.js" type="module"></script>',
    { "walk.js": 'export const label = "</script>";' },
    "/pages/trips.html",
  );
  expect(out).toContain('<script type="module">');
  expect(out).toContain('export const label = "<\\/script>";');
  expect(out.match(/<\/script>/gi)).toHaveLength(1);
});
