// ---------------------------------------------------------------------------
// html-sanitize — output encoding and HTML sanitizing for user-controlled
// content.
//
// Pure TypeScript: no DOM, no dependencies, safe to import from client
// components, server functions and tests alike. (DOMPurify is NOT a direct
// dependency of this repo — it only appears in package.json overrides to pin
// a transitive version — so importing it here would be fragile. This module
// is a small allowlist sanitizer instead, in the spirit of the previous
// regex scrubber in safe-preview.ts, but parser-based so obfuscations that
// beat regular expressions cannot slip through.)
//
// Rules:
// - Text is always HTML-escaped (escapeHtml). React already escapes JSX
//   children and quoted attribute values; use this when building an HTML
//   string by hand (email templates, JSON-LD, style blocks).
// - URLs are validated by scheme, never by blocklist: safeHref allows
//   http/https/mailto/tel plus same-site relative URLs and fragments;
//   safeHttpUrl allows absolute http/https only; safeImageSrc additionally
//   allows data:image/* base64 payloads (screenshots, avatars).
//   javascript:, data:text/html, vbscript:, blob: and file: never pass.
// - sanitizeHtml keeps only an allowlist of tags and attributes. It drops
//   <script>/<style> (unless allowStyle)/<iframe>/<object>/<embed> and
//   friends WITH their content, strips every on* attribute and style
//   attribute, and validates every href/src. It is the only thing that may
//   feed a dangerouslySetInnerHTML / srcDoc surface with untrusted HTML.
// ---------------------------------------------------------------------------

/** Escape text for an HTML text node or a double-quoted attribute value. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Encode a value for a <script type="application/ld+json"> block.
 * JSON.stringify alone does not escape `<`, so `</script>` inside a value
 * would close the block and the rest would parse as markup. Escaping every
 * `<` (plus `>`, `&` and the line-separator code points, for defence in
 * depth) makes breakout impossible while decoding to the identical value.
 */
export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

// ASCII control characters (and DEL) are stripped before any URL check:
// browsers strip tabs/newlines from URLs, so `java\tscript:` must be judged
// after stripping, never before. Entity-encoded schemes (`&#106;avascript:`)
// never decode here, so they cannot smuggle a scheme past the allowlist.
function stripControls(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]+/g, "");
}

const ABSOLUTE_URL_SCHEMES = new Set(["http:", "https:", "mailto:", "tel:"]);

/**
 * A navigable link target. Absolute http/https/mailto/tel URLs pass through
 * (normalised by the URL parser, so the value checked is the value used);
 * same-site relative URLs (`/path`, `./x`, `../x`, `#frag`) and
 * protocol-relative URLs (`//host/path`, normalised to https:) pass through.
 * Anything else — javascript:, data:, vbscript:, blob:, file:, bare hostnames
 * with no scheme — returns null: render plain text instead of a link.
 */
export function safeHref(value: string | null | undefined): string | null {
  if (value == null) return null;
  const raw = stripControls(String(value)).trim();
  if (!raw) return null;
  if (raw.startsWith("#")) return raw;
  if (raw.startsWith("//")) {
    try {
      const parsed = new URL(`https:${raw}`);
      return parsed.protocol === "https:" ? parsed.href : null;
    } catch {
      return null;
    }
  }
  if (raw.startsWith("/") || raw.startsWith("./") || raw.startsWith("../")) {
    return raw;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) {
    try {
      const parsed = new URL(raw);
      return ABSOLUTE_URL_SCHEMES.has(parsed.protocol) ? parsed.href : null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Absolute http/https URLs only (no relative URLs, no other schemes).
 * For iframe `src` and other loads where a relative or non-web URL would be
 * meaningless or dangerous.
 */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (value == null) return null;
  const raw = stripControls(String(value)).trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * An <img>/<video>/<audio> `src`. Absolute http/https and same-site relative
 * URLs pass; data: URIs pass only as base64 image payloads
 * (`data:image/png;base64,...` — screenshots and avatars). data:text/html,
 * javascript: and everything else return null.
 */
export function safeImageSrc(value: string | null | undefined): string | null {
  if (value == null) return null;
  const raw = stripControls(String(value)).trim();
  if (!raw) return null;
  if (/^data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=_-]+$/.test(raw)) return raw;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return safeHttpUrl(raw);
}

/**
 * A CSS colour value for interpolation into a <style> block. Accepts hex,
 * rgb()/rgba()/hsl()/hsla(), var(--token) and single-word named colours
 * (including `transparent` and `currentColor`). Anything else — `url(`,
 * `expression(`, `</style>` breakout attempts, `!important` smuggling —
 * returns null: drop the declaration instead of emitting it.
 */
export function safeCssColor(value: string | null | undefined): string | null {
  if (value == null) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3}([0-9a-fA-F]{2})?)?$/.test(raw)) return raw;
  if (/^(rgba?|hsla?)\(\s*[\d\s.,%/-]+\s*\)$/.test(raw)) return raw;
  if (/^var\(--[A-Za-z0-9-]+\)$/.test(raw)) return raw;
  if (/^[a-zA-Z]+$/.test(raw)) return raw;
  return null;
}

// ---------------------------------------------------------------------------
// sanitizeHtml
// ---------------------------------------------------------------------------

export interface SanitizeHtmlOptions {
  /**
   * Keep <style> blocks (their text is preserved verbatim). Generated-site
   * thumbnails need their styles; every other caller should leave this off.
   * A style block containing `expression(` or `javascript:` is dropped whole.
   */
  allowStyle?: boolean;
}

/** Tags whose content is dropped along with the tag (never just the tag). */
const DROP_CONTENT = new Set([
  "script",
  "iframe",
  "object",
  "embed",
  "link",
  "meta",
  "base",
  "title",
  "noscript",
  "template",
  "textarea",
  "foreignobject",
]);

/**
 * Tag -> allowed attributes. `*` applies to every allowed tag. No `style`
 * attribute anywhere (CSS injection), no `on*` attributes anywhere, no
 * `srcset`/`background`/`formaction`/`action`/`dynsrc`/`lowsrc`/`usemap`.
 */
const ALLOWED_TAGS: Record<string, ReadonlySet<string>> = {
  a: new Set(["href", "title", "rel", "target"]),
  abbr: new Set(["title"]),
  blockquote: new Set(["cite"]),
  img: new Set(["src", "alt", "title", "width", "height", "loading"]),
  td: new Set(["colspan", "rowspan"]),
  th: new Set(["colspan", "rowspan", "scope"]),
  svg: new Set(["viewbox", "width", "height", "fill", "stroke", "stroke-width", "aria-hidden", "role"]),
  g: new Set(["fill", "stroke", "stroke-width", "transform", "clip-path"]),
  path: new Set(["d", "fill", "stroke", "stroke-width", "transform", "clip-rule", "fill-rule"]),
  circle: new Set(["cx", "cy", "r", "fill", "stroke", "stroke-width", "transform"]),
  rect: new Set(["x", "y", "width", "height", "rx", "ry", "fill", "stroke", "stroke-width", "transform"]),
  line: new Set(["x1", "y1", "x2", "y2", "stroke", "stroke-width", "transform"]),
  polyline: new Set(["points", "fill", "stroke", "stroke-width", "transform"]),
  polygon: new Set(["points", "fill", "stroke", "stroke-width", "transform"]),
  ellipse: new Set(["cx", "cy", "rx", "ry", "fill", "stroke", "stroke-width", "transform"]),
  defs: new Set([]),
  clippath: new Set(["id"]),
  use: new Set(["href", "xlink:href", "width", "height", "x", "y"]),
};

const GLOBAL_ATTRS = new Set(["class", "id", "title"]);

// Tags that render with no children and no closing tag.
const VOID_TAGS = new Set(["br", "hr", "img", "wbr"]);

// Plain structural/formatting tags with no per-tag attributes.
const BARE_TAGS = new Set([
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "small",
  "sub",
  "sup",
  "mark",
  "code",
  "pre",
  "kbd",
  "samp",
  "p",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "span",
  "div",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "figure",
  "figcaption",
]);

function isAllowedTag(tag: string): boolean {
  return tag in ALLOWED_TAGS || BARE_TAGS.has(tag);
}

/**
 * Decode HTML entities once, before validation and re-encoding. Without
 * this, `&#106;avascript:` would sail past the scheme check (the URL parser
 * never decodes entities) and `&amp;` in a legit query string would
 * double-encode to `&amp;amp;` on output. Decoding first means the value
 * validated is the value the browser will use, and escapeHtml on output
 * re-encodes it exactly once.
 */
function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (whole, body: string) => {
    const lower = body.toLowerCase();
    switch (lower) {
      case "amp":
        return "&";
      case "lt":
        return "<";
      case "gt":
        return ">";
      case "quot":
        return '"';
      case "apos":
        return "'";
      case "tab":
        return "\t";
      case "newline":
        return "\n";
      case "colon":
        return ":";
      case "sol":
        return "/";
      default:
        break;
    }
    let code = Number.NaN;
    if (body.startsWith("#x") || body.startsWith("#X")) {
      code = Number.parseInt(body.slice(2), 16);
    } else if (body.startsWith("#")) {
      code = Number.parseInt(body.slice(1), 10);
    }
    if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return whole;
    if (code >= 0xd800 && code <= 0xdfff) return whole;
    return String.fromCodePoint(code);
  });
}

function allowedAttrsFor(tag: string): ReadonlySet<string> {
  return ALLOWED_TAGS[tag] ?? new Set<string>();
}

const NUMERIC_ATTR = /^[\d\s.,%\-+eE]+$/;
const PATH_DATA = /^[\d\s.,MLHVCSQTAZmlhvcsqtaz\-+eE]+$/;
const TRANSFORM_VALUE =
  /^([a-zA-Z]+\([\d\s.,\-+eE]+\))(\s+[a-zA-Z]+\([\d\s.,\-+eE]+\))*$/;

function validateAttr(tag: string, name: string, value: string): string | null {
  const lower = name.toLowerCase();
  if (lower.startsWith("on")) return null;
  if (lower === "style" || lower === "srcset" || lower === "background") return null;
  if (!GLOBAL_ATTRS.has(lower) && !allowedAttrsFor(tag).has(lower)) return null;

  switch (lower) {
    case "href":
      if (tag === "use") {
        if (value.trim().startsWith("#")) return value.trim();
        return safeHttpUrl(value);
      }
      return safeHref(value);
    case "xlink:href": {
      if (value.trim().startsWith("#")) return value.trim();
      return safeHttpUrl(value);
    }
    case "src":
      return safeImageSrc(value);
    case "cite":
      return safeHref(value);
    case "target":
      return value === "_blank" ? "_blank" : null;
    case "rel":
      return value;
    case "width":
    case "height":
      return /^[\d.]+%?$/.test(value.trim()) ? value.trim() : null;
    case "colspan":
    case "rowspan":
      return /^\d+$/.test(value.trim()) ? value.trim() : null;
    case "loading":
      return value === "lazy" || value === "eager" ? value : null;
    case "scope":
      return ["col", "row", "colgroup", "rowgroup"].includes(value) ? value : null;
    case "viewbox":
      return NUMERIC_ATTR.test(value.trim()) ? value.trim() : null;
    case "d":
      return PATH_DATA.test(value.trim()) ? value.trim() : null;
    case "transform":
      return TRANSFORM_VALUE.test(value.trim()) ? value.trim() : null;
    case "fill":
    case "stroke":
      if (value.trim() === "none" || value.trim() === "currentColor") return value.trim();
      if (/^url\(#[\w-]+\)$/.test(value.trim())) return value.trim();
      return safeCssColor(value);
    case "cx":
    case "cy":
    case "r":
    case "x":
    case "y":
    case "x1":
    case "y1":
    case "x2":
    case "y2":
    case "rx":
    case "ry":
    case "stroke-width":
    case "points":
      return NUMERIC_ATTR.test(value.trim()) ? value.trim() : null;
    case "clip-path":
      return /^url\(#[\w-]+\)$/.test(value.trim()) ? value.trim() : null;
    default:
      return value;
  }
}

/** Find `</name` (case-insensitive) at or after `from`; -1 when absent. */
function findCloseTag(html: string, name: string, from: number): number {
  const needle = `</${name}`;
  const lower = html.toLowerCase();
  let at = lower.indexOf(needle, from);
  while (at !== -1) {
    const after = html[at + needle.length];
    if (after === undefined || after === ">" || after === "/" || /\s/.test(after)) return at;
    at = lower.indexOf(needle, at + 1);
  }
  return -1;
}

/**
 * Sanitize untrusted HTML to an allowlist. Script/style/iframe/object/embed
 * and friends are dropped with their content; every other disallowed tag is
 * dropped but its children are kept; attributes are allowlisted per tag and
 * URL attributes are scheme-validated. Malformed input degrades to escaped
 * text — it never passes through raw.
 */
export function sanitizeHtml(html: string | null | undefined, options: SanitizeHtmlOptions = {}): string {
  if (!html) return "";
  const out: string[] = [];
  const stack: string[] = [];
  const len = html.length;
  let i = 0;

  const closeTo = (tag: string) => {
    const idx = stack.lastIndexOf(tag);
    if (idx === -1) return;
    for (let k = stack.length - 1; k >= idx; k--) out.push(`</${stack[k]}>`);
    stack.length = idx;
  };

  while (i < len) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      out.push(escapeHtml(decodeEntities(html.slice(i))));
      break;
    }
    if (lt > i) out.push(escapeHtml(decodeEntities(html.slice(i, lt))));
    i = lt;

    // Comments, doctype, processing instructions, CDATA: drop whole.
    if (html.startsWith("<!--", i)) {
      const end = html.indexOf("-->", i + 4);
      i = end === -1 ? len : end + 3;
      continue;
    }
    if (html.startsWith("<!", i) || html.startsWith("<?", i)) {
      const end = html.indexOf(">", i + 2);
      i = end === -1 ? len : end + 1;
      continue;
    }

    const isClose = html[i + 1] === "/";
    const nameStart = i + (isClose ? 2 : 1);
    const nameMatch = /^[A-Za-z][A-Za-z0-9-]*/.exec(html.slice(nameStart, nameStart + 24));
    if (!nameMatch) {
      // Not a tag — a stray "<" is text.
      out.push("&lt;");
      i += 1;
      continue;
    }
    const rawName = nameMatch[0];
    const tag = rawName.toLowerCase();
    let j = nameStart + rawName.length;

    if (isClose) {
      const end = html.indexOf(">", j);
      if (end === -1) break;
      if (isAllowedTag(tag) && !VOID_TAGS.has(tag)) closeTo(tag);
      i = end + 1;
      continue;
    }

    // Parse attributes up to ">" (quote-aware) or "/>".
    const attrs: Array<[string, string | null]> = [];
    let selfClosing = false;
    let malformed = false;
    while (j < len) {
      while (j < len && /\s/.test(html[j])) j++;
      if (j >= len) {
        malformed = true;
        break;
      }
      if (html[j] === ">") {
        j++;
        break;
      }
      if (html[j] === "/" && html[j + 1] === ">") {
        selfClosing = true;
        j += 2;
        break;
      }
      if (html[j] === "/") {
        j++;
        continue;
      }
      const attrMatch = /^[^\s=/>]+/.exec(html.slice(j, j + 64));
      if (!attrMatch) {
        malformed = true;
        break;
      }
      const attrName = attrMatch[0];
      j += attrName.length;
      while (j < len && /\s/.test(html[j])) j++;
      let attrValue: string | null = null;
      if (html[j] === "=") {
        j++;
        while (j < len && /\s/.test(html[j])) j++;
        const quote = html[j];
        if (quote === '"' || quote === "'") {
          const end = html.indexOf(quote, j + 1);
          if (end === -1) {
            malformed = true;
            break;
          }
          attrValue = html.slice(j + 1, end);
          j = end + 1;
        } else {
          const valueMatch = /^[^\s>]*/.exec(html.slice(j, j + 2048));
          attrValue = valueMatch ? valueMatch[0] : "";
          j += attrValue.length;
        }
      }
      attrs.push([attrName, attrValue]);
    }
    if (malformed) {
      // Unterminated tag: escape the "<" and continue after it.
      out.push("&lt;");
      i = lt + 1;
      continue;
    }

    // Raw-text / drop-content elements: consume through their close tag.
    // Void drop tags (<embed>, <link>, <meta>, <base>) have no content and
    // no close tag — consuming to a close tag would swallow the rest of
    // the document, so only the tag itself is skipped.
    const isStyle = tag === "style";
    if (DROP_CONTENT.has(tag) || isStyle) {
      if (tag === "embed" || tag === "link" || tag === "meta" || tag === "base") {
        i = j;
        continue;
      }
      const closeAt = findCloseTag(html, tag, j);
      if (isStyle && options.allowStyle) {
        const body = closeAt === -1 ? html.slice(j) : html.slice(j, closeAt);
        if (!/expression\s*\(|javascript\s*:/i.test(body)) {
          out.push(`<style>${body}</style>`);
        }
      }
      if (closeAt === -1) {
        i = len;
      } else {
        const end = html.indexOf(">", closeAt);
        i = end === -1 ? len : end + 1;
      }
      continue;
    }

    if (!isAllowedTag(tag)) {
      // Disallowed tag, keep the children (e.g. <form>, <input>, <video>).
      i = j;
      continue;
    }

    // Allowed tag: emit with validated attributes (entities decoded first,
    // so the validated value is the value the browser will use).
    const kept: string[] = [];
    for (const [attrName, attrValue] of attrs) {
      const validated = validateAttr(tag, attrName, decodeEntities(attrValue ?? ""));
      if (validated == null) continue;
      kept.push(` ${attrName.toLowerCase()}="${escapeHtml(validated)}"`);
    }
    if (tag === "a") {
      // A _blank link without noopener hands the new page window.opener.
      // Merge with any author-supplied rel instead of trusting it.
      const hasTarget = kept.some((a) => a.startsWith(" target="));
      if (hasTarget) {
        const relIdx = kept.findIndex((a) => a.startsWith(" rel="));
        if (relIdx === -1) {
          kept.push(' rel="noopener noreferrer"');
        } else {
          const relValue = kept[relIdx].slice(6, -1);
          const tokens = relValue.split(/\s+/).filter(Boolean);
          for (const token of ["noopener", "noreferrer"]) {
            if (!tokens.includes(token)) tokens.push(token);
          }
          kept[relIdx] = ` rel="${tokens.join(" ")}"`;
        }
      }
    }
    if (VOID_TAGS.has(tag)) {
      out.push(`<${tag}${kept.join("")}>`);
    } else if (selfClosing) {
      out.push(`<${tag}${kept.join("")}></${tag}>`);
    } else {
      out.push(`<${tag}${kept.join("")}>`);
      stack.push(tag);
    }
    i = j;
  }

  while (stack.length) out.push(`</${stack.pop() as string}>`);
  return out.join("");
}
