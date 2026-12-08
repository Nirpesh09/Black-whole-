// Pure helpers for the Node-served workspace preview (/api/preview/:projectId).
//
// The preview serves one merged document for the home page, so a relative
// link inside it (href="tutors.html") resolves against /api/preview/<uuid>
// and navigates the iframe to /api/preview/tutors.html — which is not a
// project id, so the route answers 400 "Bad request". The token (u/t query
// params) is dropped by relative navigation for the same reason. These
// helpers rewrite every in-page link to a preview URL that keeps the token
// and names the target page (?page=...), so inner navigation stays inside
// the preview with a valid token.
//
// No imports: this module is unit-tested directly and used by the preview
// route only.

/**
 * Headers for every preview response. The Access-Control-Allow-Origin is
 * load-bearing for the nav shim: the preview iframe is sandboxed without
 * allow-same-origin, so its origin is opaque ("null") and its fetch of
 * the next page is a cross-origin read. Without this header the browser
 * rejects the fetch and every preview click falls back to a full load.
 * The value is "null" (not "*") so only opaque origins may read the
 * response, and the preview URL itself is still gated by its signed
 * token — this header grants no access to anyone who does not already
 * hold the token.
 */
export function previewResponseHeaders(contentType: string): Record<string, string> {
  return {
    "content-type": contentType,
    "cache-control": "no-store",
    // Only the workspace may frame this preview.
    "content-security-policy": "frame-ancestors 'self'",
    "referrer-policy": "no-referrer",
    "access-control-allow-origin": "null",
  };
}

export type PreviewLinkTarget = { path: string; hash: string };

/** Collapse ".", ".." and duplicate slashes; always returns a "/..." path. */
export function normalizePreviewPath(input: string): string {
  const parts: string[] = [];
  for (const seg of String(input || "/").split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      parts.pop();
      continue;
    }
    parts.push(seg);
  }
  return "/" + parts.join("/");
}

function isExternalOrSpecial(raw: string): boolean {
  if (!raw) return true;
  // Absolute URL with a scheme (http:, https:, data:, blob:, mailto:,
  // tel:, javascript:), protocol-relative (//host/...) or fragment-only.
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return true;
  if (raw.startsWith("//") || raw.startsWith("#")) return true;
  return false;
}

/**
 * Resolve a link found in a preview page to a site path.
 * currentPage is the page the link lives on ("/index.html", "/tutors.html",
 * "/guide/intro.html", ...). Returns null for links that must not be
 * rewritten (external URLs, fragments, data:/mailto:/javascript:, empty).
 * The original query string is dropped (the preview URL carries its own
 * u/t/page params); a trailing fragment is preserved as `hash`.
 */
export function resolvePreviewPage(
  currentPage: string,
  href: string,
): PreviewLinkTarget | null {
  const raw = (href ?? "").trim();
  if (isExternalOrSpecial(raw)) return null;
  let rest = raw;
  let hash = "";
  const hashIndex = rest.indexOf("#");
  if (hashIndex >= 0) {
    hash = rest.slice(hashIndex);
    rest = rest.slice(0, hashIndex);
  }
  const queryIndex = rest.indexOf("?");
  if (queryIndex >= 0) rest = rest.slice(0, queryIndex);
  if (!rest) return null;
  if (rest.startsWith("/api/preview/")) return null;
  const path = rest.startsWith("/")
    ? normalizePreviewPath(rest)
    : normalizePreviewPath(
        `${currentPage.slice(0, currentPage.lastIndexOf("/") + 1)}${rest}`,
      );
  return { path, hash };
}

export type PreviewPageUrlOpts = {
  projectId: string;
  userId: string;
  token: string;
  /** Site path of the target page ("/tutors.html" or "tutors.html"). */
  page: string;
  /** Keep X-Ray mode on across navigation. */
  xray?: boolean;
};

/** Absolute preview URL for one page of the draft site. */
export function buildPreviewPageUrl(opts: PreviewPageUrlOpts): string {
  const page = cleanPreviewPage(opts.page);
  const params =
    `u=${encodeURIComponent(opts.userId)}` +
    `&t=${encodeURIComponent(opts.token)}` +
    (page ? `&page=${encodeURIComponent(page)}` : "");
  return `/api/preview/${opts.projectId}?${params}${opts.xray ? "&xray=1" : ""}`;
}

/**
 * The ?page= value for a site path, in its clean form: a page is named by
 * its route, never its file name — "/tutors.html" and "/pages/tutors.html"
 * both become "tutors", "/guide/intro.html" becomes "guide/intro", and
 * the home page becomes "" (no page param at all — the route serves the
 * home page when ?page= is absent). Assets keep their file paths
 * ("css/styles.css"). The 404 page is not a route and keeps its name.
 */
export function cleanPreviewPage(path: string): string {
  const p = normalizePreviewPath(path);
  if (/^\/404\.html?$/i.test(p)) return "404.html";
  if (!/\.html?$/i.test(p)) return p.replace(/^\//, "");
  const route = p.replace(/^\/pages\//, "/").replace(/\.html?$/i, "");
  if (route === "/index" || route === "") return "";
  return route.replace(/^\//, "");
}

export type RewritePreviewLinksOpts = Omit<PreviewPageUrlOpts, "page"> & {
  /** Page the HTML belongs to ("/index.html" for the home page). */
  currentPage: string;
};

const LINK_TAGS = "(?:a|link|img|script|form|source|video|audio|iframe|embed|input|track)";
const URL_ATTRS = "(?:href|src|action|poster|data-src)";

/**
 * Rewrite every in-page link of a preview document to a preview URL that
 * keeps the signed token and names the target page, so clicking a link
 * navigates the preview iframe to another page of the same draft instead
 * of dropping the token and 400ing on /api/preview/<page>. Absolute URLs,
 * fragments, data:/mailto: links and already-preview URLs are left alone.
 * srcset candidates are rewritten individually.
 */
export function rewritePreviewLinks(html: string, opts: RewritePreviewLinksOpts): string {
  const toPreviewUrl = (value: string): string | null => {
    const target = resolvePreviewPage(opts.currentPage, value);
    if (!target) return null;
    return buildPreviewPageUrl({ ...opts, page: target.path }) + target.hash;
  };

  // Rewrite URL attributes, but only on tags that carry page links or
  // assets — never on <base> (its href sets the resolution base itself).
  const tagRe = new RegExp(`<(${LINK_TAGS})\\b([^>]*)>`, "gi");
  const attrRe = new RegExp(
    `(\\s(?:${URL_ATTRS}|srcset)=)(["'])([^"']*)\\2`,
    "gi",
  );
  return html.replace(tagRe, (tagMatch, tagName: string, attrs: string) => {
    const rewritten = attrs.replace(
      attrRe,
      (attrMatch: string, prefix: string, quote: string, value: string) => {
        if (/^\s*srcset\s*=/i.test(prefix)) {
          const candidates = value
            .split(",")
            .map((part) => {
              const trimmed = part.trim();
              if (!trimmed) return part;
              const [url, ...rest] = trimmed.split(/\s+/);
              const next = toPreviewUrl(url);
              return next ? [next, ...rest].join(" ") : part;
            })
            .join(", ");
          return `${prefix}${quote}${candidates}${quote}`;
        }
        const next = toPreviewUrl(value);
        return next ? `${prefix}${quote}${next}${quote}` : attrMatch;
      },
    );
    return `<${tagName}${rewritten}>`;
  });
}

/**
 * Rewrite relative url(...) references inside a served CSS file to preview
 * URLs, so a stylesheet's background images and fonts load from the draft
 * instead of resolving against /api/preview/ and 400ing. currentPage is the
 * CSS file's own site path ("/css/styles.css").
 */
export function rewriteCssUrls(css: string, opts: RewritePreviewLinksOpts): string {
  return css.replace(
    /url\(\s*(["']?)([^"')]+?)\1\s*\)/gi,
    (match: string, quote: string, value: string) => {
      const target = resolvePreviewPage(opts.currentPage, value);
      if (!target) return match;
      const next = buildPreviewPageUrl({ ...opts, page: target.path }) + target.hash;
      return `url(${quote}${next}${quote})`;
    },
  );
}
