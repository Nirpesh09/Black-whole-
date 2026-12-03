import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  safeCssColor,
  safeHref,
  safeHttpUrl,
  safeImageSrc,
  safeJsonLd,
  sanitizeHtml,
} from "../html-sanitize";

describe("escapeHtml", () => {
  it("escapes markup characters in text and attribute contexts", () => {
    expect(escapeHtml(`<script>alert("x")</script> & 'quoted'`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;quoted&#39;",
    );
  });
});

describe("safeHref", () => {
  it("passes http/https/mailto/tel and same-site relative URLs", () => {
    expect(safeHref("https://blackwhole.online/u/nirpesh")).toBe(
      "https://blackwhole.online/u/nirpesh",
    );
    expect(safeHref("http://example.com")).toBe("http://example.com/");
    expect(safeHref("mailto:hi@example.com")).toBe("mailto:hi@example.com");
    expect(safeHref("tel:+919999999999")).toBe("tel:+919999999999");
    expect(safeHref("/p/my-site")).toBe("/p/my-site");
    expect(safeHref("#section")).toBe("#section");
  });

  it("normalises protocol-relative URLs to https", () => {
    expect(safeHref("//evil.example/x")).toBe("https://evil.example/x");
  });

  it("rejects script-executing and non-web schemes", () => {
    for (const bad of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "  javascript:alert(1)",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
      "vbscript:msgbox(1)",
      "blob:https://blackwhole.online/abc",
      "file:///etc/passwd",
      "example.com/no-scheme",
      "",
      "   ",
    ]) {
      expect(safeHref(bad), bad).toBeNull();
    }
  });

  it("rejects entity-encoded scheme smuggling", () => {
    expect(safeHref("&#106;avascript:alert(1)")).toBeNull();
    expect(safeHref("&#x6A;avascript:alert(1)")).toBeNull();
  });
});

describe("safeHttpUrl", () => {
  it("passes absolute http/https only", () => {
    expect(safeHttpUrl("https://live.hyperbrowser.ai/session")).toBe(
      "https://live.hyperbrowser.ai/session",
    );
    expect(safeHttpUrl("/p/x")).toBeNull();
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("data:text/html,hi")).toBeNull();
  });
});

describe("safeImageSrc", () => {
  it("passes https, relative and base64 image data URIs", () => {
    expect(safeImageSrc("https://cdn.example/a.png")).toBe("https://cdn.example/a.png");
    expect(safeImageSrc("/og-image.jpg")).toBe("/og-image.jpg");
    expect(
      safeImageSrc("data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=="),
    ).toBe("data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==");
  });

  it("rejects non-image data URIs and script schemes", () => {
    expect(safeImageSrc("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(safeImageSrc("data:image/svg+xml,<svg onload=alert(1)>")).toBeNull();
    expect(safeImageSrc("javascript:alert(1)")).toBeNull();
  });
});

describe("safeCssColor", () => {
  it("passes the colours chart configs actually use", () => {
    expect(safeCssColor("var(--chart-1)")).toBe("var(--chart-1)");
    expect(safeCssColor("#141414")).toBe("#141414");
    expect(safeCssColor("rgb(20, 20, 20)")).toBe("rgb(20, 20, 20)");
    expect(safeCssColor("hsl(0, 0%, 8%)")).toBe("hsl(0, 0%, 8%)");
    expect(safeCssColor("transparent")).toBe("transparent");
  });

  it("rejects style-breakout and function payloads", () => {
    for (const bad of [
      "red;}</style><script>alert(1)</script><style>",
      "red; --x: url(javascript:alert(1))",
      "expression(alert(1))",
      "var(--x, red)",
      "red !important",
      'red" onload="alert(1)',
      "",
    ]) {
      expect(safeCssColor(bad), bad).toBeNull();
    }
  });
});

describe("safeJsonLd", () => {
  it("neutralises a </script> breakout and decodes back identically", () => {
    const payload = {
      name: 'Evil</script><script>alert(document.domain)</script>',
      description: "a & b > c < d",
    };
    const encoded = safeJsonLd(payload);
    expect(encoded).not.toContain("</script>");
    expect(encoded).not.toContain("<script>");
    expect(encoded).not.toContain("<");
    expect(JSON.parse(encoded)).toEqual(payload);
  });

  it("escapes the line separators that break <script> parsing", () => {
    const encoded = safeJsonLd({ text: "line\u2028separator\u2029here" });
    expect(encoded).not.toContain("\u2028");
    expect(encoded).not.toContain("\u2029");
    expect(JSON.parse(encoded)).toEqual({ text: "line\u2028separator\u2029here" });
  });
});

describe("sanitizeHtml", () => {
  it("strips script elements with their content", () => {
    expect(sanitizeHtml('<p>hi</p><script>alert(1)</script><p>bye</p>')).toBe(
      "<p>hi</p><p>bye</p>",
    );
    expect(sanitizeHtml('<SCRIPT SRC="https://evil.example/x.js"></SCRIPT>ok')).toBe("ok");
    expect(sanitizeHtml('a<script>var x = "</scr" + "ipt>";</script>b')).toBe("ab");
  });

  it("strips event-handler attributes, quoted and unquoted", () => {
    expect(
      sanitizeHtml('<img src="https://a.example/x.png" onerror="alert(1)" alt="x">'),
    ).toBe('<img src="https://a.example/x.png" alt="x">');
    expect(sanitizeHtml('<div onclick=alert(1)>x</div>')).toBe("<div>x</div>");
    expect(sanitizeHtml('<svg><animate onbegin="alert(1)"></animate></svg>')).toBe("<svg></svg>");
    expect(sanitizeHtml('<details open ontoggle="alert(1)">x</details>')).toBe("x");
  });

  it("neutralises javascript: hrefs, quoted, unquoted and obfuscated", () => {
    expect(sanitizeHtml('<a href="javascript:alert(1)">click</a>')).toBe("<a>click</a>");
    expect(sanitizeHtml("<a href='JaVaScRiPt:alert(1)'>click</a>")).toBe("<a>click</a>");
    expect(sanitizeHtml("<a href=javascript:alert(1)>click</a>")).toBe("<a>click</a>");
    expect(sanitizeHtml('<a href="java\tscript:alert(1)">click</a>')).toBe("<a>click</a>");
    expect(sanitizeHtml('<a href="data:text/html,<script>alert(1)</script>">click</a>')).toBe(
      "<a>click</a>",
    );
    expect(sanitizeHtml('<a href="vbscript:msgbox(1)">click</a>')).toBe("<a>click</a>");
  });

  it("drops dangerous tags with their content and keeps their text siblings", () => {
    expect(
      sanitizeHtml('<p>ok</p><iframe srcdoc="<script>alert(1)</script>"></iframe><p>still</p>'),
    ).toBe("<p>ok</p><p>still</p>");
    expect(sanitizeHtml('<object data="https://evil.example/x"></object>safe')).toBe("safe");
    expect(sanitizeHtml('<embed src="https://evil.example/x">safe')).toBe("safe");
    expect(sanitizeHtml('<form action="javascript:alert(1)"><input value="x">text</form>')).toBe(
      "text",
    );
    expect(sanitizeHtml('<math><mi//xlink:href="data:x,<script>alert(4)</script>">x</mi></math>')).toBe(
      "x",
    );
  });

  it("preserves safe markup: b/i/a with https href, lists, images", () => {
    expect(
      sanitizeHtml(
        '<p>Hello <b>bold</b> and <i>italic</i> — <a href="https://blackwhole.online/">site</a></p><ul><li>one</li><li>two</li></ul>',
      ),
    ).toBe(
      '<p>Hello <b>bold</b> and <i>italic</i> — <a href="https://blackwhole.online/">site</a></p><ul><li>one</li><li>two</li></ul>',
    );
    expect(
      sanitizeHtml('<img src="https://cdn.example/a.png" alt="A" width="600" height="400">'),
    ).toBe('<img src="https://cdn.example/a.png" alt="A" width="600" height="400">');
    expect(sanitizeHtml('<a href="/p/site" target="_blank">x</a>')).toBe(
      '<a href="/p/site" target="_blank" rel="noopener noreferrer">x</a>',
    );
  });

  it("keeps generated-site styling when allowStyle is on, and drops it otherwise", () => {
    const html = "<style>.a{color:red}</style><div class=\"a\">x</div>";
    expect(sanitizeHtml(html, { allowStyle: true })).toBe(html);
    expect(sanitizeHtml(html)).toBe('<div class="a">x</div>');
    expect(
      sanitizeHtml("<style>.a{background:url(javascript:alert(1))}</style>x", {
        allowStyle: true,
      }),
    ).toBe("x");
  });

  it("escapes stray markup and closes open tags instead of passing input through", () => {
    expect(sanitizeHtml("a < b and 1 < 2")).toBe("a &lt; b and 1 &lt; 2");
    expect(sanitizeHtml("<p>unclosed")).toBe("<p>unclosed</p>");
    expect(sanitizeHtml("text</p>more")).toBe("textmore");
    expect(sanitizeHtml('<a href="https://x.example/" title="a&quot; onmouseover=&quot;alert(1)">x</a>')).toBe(
      '<a href="https://x.example/" title="a&quot; onmouseover=&quot;alert(1)">x</a>',
    );
  });

  it("strips style attributes and srcset, and validates svg geometry", () => {
    expect(sanitizeHtml('<p style="background:url(javascript:alert(1))">x</p>')).toBe("<p>x</p>");
    expect(
      sanitizeHtml('<img src="https://a.example/x.png" srcset="https://evil.example/x.png 2x">'),
    ).toBe('<img src="https://a.example/x.png">');
    expect(sanitizeHtml('<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>')).toBe(
      '<svg viewbox="0 0 24 24"><path d="M0 0h24v24H0z"></path></svg>',
    );
    expect(sanitizeHtml('<svg><foreignObject><iframe src="https://evil.example"></iframe></foreignObject></svg>')).toBe(
      "<svg></svg>",
    );
  });
});
