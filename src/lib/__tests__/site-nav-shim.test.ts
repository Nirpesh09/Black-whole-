import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JSDOM } from "jsdom";
import { BW_NAV_SHIM_SCRIPT, injectNavShim } from "../site-nav-shim";

// Regression tests for the "every click is a full page load" complaint
// (2026-12-08): a generated site felt like disconnected pages because each
// navigation reloaded the whole document. The serving layer injects the
// nav shim into every page; these tests run the real shim inside isolated
// jsdom windows with a mocked fetch.

const HOME_URL = "https://blackwhole.online/p/tutorsphere/";
const TUTORS_URL = "https://blackwhole.online/p/tutorsphere/tutors";
const PRICING_URL = "https://blackwhole.online/p/tutorsphere/pricing";

const HOME_HTML = `<!DOCTYPE html><html><head><base data-bw-base="/p/tutorsphere/" data-bw-slug="tutorsphere" data-bw-file="/index.html"><title>Home</title></head><body><h1>Home</h1><a href="/p/tutorsphere/tutors">Find tutors</a></body></html>`;
const TUTORS_HTML = `<!DOCTYPE html><html><head><base data-bw-base="/p/tutorsphere/" data-bw-slug="tutorsphere" data-bw-file="/pages/tutors.html"><title>Tutors</title></head><body><h1>All tutors</h1><div id="list">list</div><script>window.__tutorsScriptRan = true;</script><script>document.addEventListener("DOMContentLoaded", function () { document.body.setAttribute("data-dom-ready", "1"); });</script><a href="/p/tutorsphere/">Home</a></body></html>`;
const PRICING_HTML = `<!DOCTYPE html><html><head><title>Pricing</title></head><body><h1>Pricing</h1></body></html>`;

const PAGES: Record<string, string> = {
  [HOME_URL]: HOME_HTML,
  [TUTORS_URL]: TUTORS_HTML,
  [PRICING_URL]: PRICING_HTML,
};

type TestWindow = ReturnType<typeof makeWindow>["window"];

function makeWindow(url: string, bodyHtml: string) {
  const dom = new JSDOM(
    `<!DOCTYPE html><html><head><base data-bw-base="/p/tutorsphere/" data-bw-slug="tutorsphere" data-bw-file="/index.html"><title>Home</title></head><body>${bodyHtml}</body></html>`,
    // "dangerously" so that scripts the shim re-creates on a swap actually
    // execute, as they do in a real browser. ("outside-only" leaves every
    // dynamically inserted script inert, which would make the script
    // re-execution tests vacuous.) The initial page has no scripts, so
    // nothing runs at parse time.
    { url, runScripts: "dangerously", pretendToBeVisual: true },
  );
  const { window } = dom;
  window.scrollTo = vi.fn() as never;
  window.HTMLElement.prototype.scrollIntoView = vi.fn() as never;
  window.fetch = vi.fn(async (input: unknown) => {
    const raw =
      typeof input === "string" ? input : String((input as { href?: string }).href ?? input);
    // A real server never sees the fragment: strip it before lookup, and
    // report the response URL without it, as a real fetch does.
    const href = raw.split("#")[0];
    const text = PAGES[href];
    if (!text) {
      return {
        ok: false,
        status: 404,
        url: href,
        headers: { get: () => "text/html" },
        text: async () => "not found",
      };
    }
    return {
      ok: true,
      status: 200,
      url: href,
      headers: { get: () => "text/html; charset=utf-8" },
      text: async () => text,
    };
  }) as never;
  return { dom, window };
}

function install(window: TestWindow, locationOverride?: Location) {
  // Evaluate the shim with `location` as a parameter so a test can hand
  // it a location whose origin reads "null" (a sandboxed preview iframe)
  // — jsdom's Location.origin is non-configurable, so it cannot be
  // shadowed on the real object. The shim only reads location
  // properties (pathname/search/href/protocol/host/origin), so a Proxy
  // delegating everything except origin is a faithful stand-in.
  const fn = new window.Function(
    "window",
    "document",
    "history",
    "location",
    "fetch",
    BW_NAV_SHIM_SCRIPT,
  ) as (
    window: TestWindow,
    document: Document,
    history: History,
    location: Location,
    fetch: typeof window.fetch,
  ) => void;
  fn(window, window.document, window.history, locationOverride ?? window.location, window.fetch);
}

function clickLink(window: TestWindow, selector: string, init: MouseEventInit = {}) {
  const link = window.document.querySelector(selector) as HTMLElement;
  link.dispatchEvent(
    new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init }),
  );
}

const flush = async (ms = 25) => new Promise((r) => setTimeout(r, ms));

describe("injectNavShim", () => {
  it("inserts the shim before </body> with the scope", () => {
    const out = injectNavShim("<html><head></head><body>hi</body></html>", "/p/tutorsphere/");
    expect(out).toContain('data-bw-nav-scope="/p/tutorsphere/"');
    expect(out.indexOf("data-bw-nav")).toBeLessThan(out.indexOf("</body>"));
    expect(out).toContain("__bwNav");
  });

  it("is idempotent", () => {
    const once = injectNavShim("<html><body>x</body></html>", "/p/x/");
    expect(injectNavShim(once, "/p/x/")).toBe(once);
  });

  it("appends when there is no </body>", () => {
    const out = injectNavShim("<html><body>x", "/p/x/");
    expect(out).toContain("data-bw-nav");
  });

  it("escapes quotes in the scope", () => {
    const out = injectNavShim("<html><body>x</body></html>", '/p/"><script>');
    expect(out).not.toContain('data-bw-nav-scope="/p/"><script>"');
    expect(out).toContain("&quot;");
  });

  it("the shim source contains no closing script tag or template literal", () => {
    expect(BW_NAV_SHIM_SCRIPT).not.toContain("</script");
    expect(BW_NAV_SHIM_SCRIPT).not.toContain("`");
    expect(BW_NAV_SHIM_SCRIPT).not.toContain("${");
  });
});

describe("nav shim — same-site clicks swap without a reload", () => {
  let window: TestWindow;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    ({ window } = makeWindow(HOME_URL, `<h1>Home</h1><a href="/p/tutorsphere/tutors">Find tutors</a>`));
    fetchMock = window.fetch as unknown as ReturnType<typeof vi.fn>;
    install(window);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("clicking a same-site link swaps the page, re-runs its scripts and moves the history", async () => {
    clickLink(window, 'a[href="/p/tutorsphere/tutors"]');
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(TUTORS_URL);
    expect(window.document.querySelector("h1")?.textContent).toBe("All tutors");
    expect(window.document.title).toBe("Tutors");
    expect(window.location.href).toBe(TUTORS_URL);
    expect((window as unknown as { __tutorsScriptRan?: boolean }).__tutorsScriptRan).toBe(true);
  });

  it("re-fires DOMContentLoaded for the swapped page", async () => {
    clickLink(window, 'a[href="/p/tutorsphere/tutors"]');
    await flush(50);
    expect(window.document.body.getAttribute("data-dom-ready")).toBe("1");
  });

  it("scrolls to a fragment on the new page", async () => {
    const link = window.document.querySelector('a[href="/p/tutorsphere/tutors"]') as HTMLElement;
    link.setAttribute("href", "/p/tutorsphere/tutors#list");
    clickLink(window, 'a[href="/p/tutorsphere/tutors#list"]');
    await flush(50);
    expect(window.HTMLElement.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it("does not intercept modifier clicks, new tabs, downloads, external or fragment links", async () => {
    window.document.body.innerHTML = `
      <a href="/p/tutorsphere/tutors" id="meta">M</a>
      <a href="/p/tutorsphere/tutors" target="_blank" id="blank">B</a>
      <a href="/p/tutorsphere/tutors" download id="dl">D</a>
      <a href="https://example.com/x" id="ext">E</a>
      <a href="#top" id="frag">F</a>
      <a href="/p/tutorsphere/assets/brochure.pdf" id="pdf">P</a>
      <form data-bw-form="contact"><button type="submit" id="submit">Send</button></form>`;
    clickLink(window, "#meta", { metaKey: true });
    clickLink(window, "#blank");
    clickLink(window, "#dl");
    clickLink(window, "#ext");
    clickLink(window, "#frag");
    clickLink(window, "#pdf");
    // NOTE: a same-URL link is NOT in this list any more — round 3
    // intercepts exact-same-URL clicks and re-renders in place (a hub
    // CTA pointing at the page already shown must not full-load).
    const submit = window.document.querySelector("#submit") as HTMLElement;
    submit.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    await flush(25);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a fragment click does not re-fetch the page", async () => {
    window.document.body.innerHTML = `<a href="#top" id="frag">Top</a><div id="top">top</div>`;
    clickLink(window, "#frag");
    await flush(50);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(window.location.hash).toBe("#top");
  });

  it("falls back without swapping when the fetch fails", async () => {
    (window.fetch as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error("network down"),
    );
    clickLink(window, 'a[href="/p/tutorsphere/tutors"]');
    await flush(50);
    expect(window.document.querySelector("h1")?.textContent).toBe("Home");
    expect(window.location.href).toBe(HOME_URL);
  });

  it("back/forward restores the previous page from the cache", async () => {
    clickLink(window, 'a[href="/p/tutorsphere/tutors"]');
    await flush(50);
    expect(window.location.href).toBe(TUTORS_URL);
    window.history.back();
    await flush(50);
    expect(window.location.href).toBe(HOME_URL);
    expect(window.document.querySelector("h1")?.textContent).toBe("Home");
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it("prefetches on hover", async () => {
    const link = window.document.querySelector('a[href="/p/tutorsphere/tutors"]') as HTMLElement;
    link.dispatchEvent(new window.MouseEvent("mouseover", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 200));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(TUTORS_URL);
  });

  it("installing twice does not double-navigate", async () => {
    install(window);
    const before = window.history.length;
    clickLink(window, 'a[href="/p/tutorsphere/tutors"]');
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(window.history.length).toBe(before + 1);
  });
});

// Regression tests for the 2026-12-08 round-2 verification: clean URLs
// worked, but several links still did full document loads —
// TutorSphere "Book a tutor" / "Browse all tutors", Tutor Market
// "Pricing" / "My Lessons" / footer "Mathematics" / "Browse all tutors".
// The published path is exercised here with the real served pages; the
// preview path (opaque origin) is exercised in the block after it.
describe("nav shim — round-2: every link swaps, including the second hop", () => {
  const HOME2 = `<!DOCTYPE html><html><head><base data-bw-base="/p/tutorsphere/" data-bw-slug="tutorsphere" data-bw-file="/index.html"><title>Home</title></head><body><h1>Home</h1><a href="/p/tutorsphere/tutors" class="btn btn-primary">Book a tutor</a><a href="/p/tutorsphere/tutors" class="btn btn-outline">Browse all tutors</a><a href="/p/tutorsphere/pricing">Pricing</a></body></html>`;
  const TUTORS2 = `<!DOCTYPE html><html><head><base data-bw-base="/p/tutorsphere/" data-bw-slug="tutorsphere" data-bw-file="/tutors.html"><title>Tutors</title></head><body><h1>Find your tutor</h1><a href="/p/tutorsphere/pricing">Pricing</a><a href="/p/tutorsphere/dashboard">My lessons</a><a href="/p/tutorsphere/tutors?subject=Mathematics">Mathematics</a></body></html>`;
  const PRICING2 = `<!DOCTYPE html><html><head><title>Pricing</title></head><body><h1>Pricing page</h1><a href="/p/tutorsphere/dashboard">My lessons</a></body></html>`;
  const DASHBOARD2 = `<!DOCTYPE html><html><head><title>Dashboard</title></head><body><h1>Dashboard page</h1></body></html>`;
  const PAGES2: Record<string, string> = {
    "https://blackwhole.online/p/tutorsphere/": HOME2,
    "https://blackwhole.online/p/tutorsphere/tutors": TUTORS2,
    "https://blackwhole.online/p/tutorsphere/tutors?subject=Mathematics": TUTORS2,
    "https://blackwhole.online/p/tutorsphere/pricing": PRICING2,
    "https://blackwhole.online/p/tutorsphere/dashboard": DASHBOARD2,
  };

  function makeWindow2() {
    const dom = new JSDOM(HOME2, {
      url: HOME_URL,
      runScripts: "dangerously",
      pretendToBeVisual: true,
    });
    const { window } = dom;
    window.scrollTo = vi.fn() as never;
    window.HTMLElement.prototype.scrollIntoView = vi.fn() as never;
    // A real server 301-redirects a ".html" address to the clean route
    // and fetch follows it: the mock reports the clean URL, as a real
    // fetch does after following the redirect.
    const fetchMock = vi.fn(async (input: unknown) => {
      const raw =
        typeof input === "string" ? input : String((input as { href?: string }).href ?? input);
      const href = raw.split("#")[0];
      const clean = href.replace(/\.html(?=[?#]|$)/, "");
      const text = PAGES2[clean] ?? PAGES2[href];
      if (!text) {
        return {
          ok: false,
          status: 404,
          url: clean,
          headers: { get: () => "text/html" },
          text: async () => "not found",
        };
      }
      return {
        ok: true,
        status: 200,
        url: clean,
        headers: { get: () => "text/html; charset=utf-8" },
        text: async () => text,
      };
    });
    window.fetch = fetchMock as never;
    install(window);
    return { window, fetchMock };
  }

  it("a CTA button on the home page swaps in place (Book a tutor / Browse all tutors)", async () => {
    const { window, fetchMock } = makeWindow2();
    clickLink(window, 'a.btn-primary[href="/p/tutorsphere/tutors"]');
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(window.document.querySelector("h1")?.textContent).toBe("Find your tutor");
    expect(window.location.href).toBe(TUTORS_URL);
    clickLink(window, 'a[href="/p/tutorsphere/tutors?subject=Mathematics"]');
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(window.location.href).toBe("https://blackwhole.online/p/tutorsphere/tutors?subject=Mathematics");
  });

  it("a link clicked on the swapped page is still intercepted (second navigation)", async () => {
    const { window, fetchMock } = makeWindow2();
    clickLink(window, 'a.btn-outline[href="/p/tutorsphere/tutors"]');
    await flush(50);
    expect(window.document.querySelector("h1")?.textContent).toBe("Find your tutor");
    // Now on the tutors page: Pricing, then My lessons on the pricing page.
    clickLink(window, 'a[href="/p/tutorsphere/pricing"]');
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(window.document.querySelector("h1")?.textContent).toBe("Pricing page");
    expect(window.location.href).toBe(PRICING_URL);
    clickLink(window, 'a[href="/p/tutorsphere/dashboard"]');
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(window.document.querySelector("h1")?.textContent).toBe("Dashboard page");
  });

  it("a raw .html link written by page JS swaps via the redirect to the clean URL", async () => {
    const { window, fetchMock } = makeWindow2();
    // A link the page's own script built with a file name, as
    // TutorMarket's header/footer builders do (href="pricing.html").
    const a = window.document.createElement("a");
    a.setAttribute("href", "pricing.html");
    a.textContent = "Pricing";
    window.document.body.appendChild(a);
    a.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://blackwhole.online/p/tutorsphere/pricing.html");
    expect(window.document.querySelector("h1")?.textContent).toBe("Pricing page");
    expect(window.location.href).toBe(PRICING_URL);
  });

  it("after a .html redirect the fragment-only popstate does not re-fetch", async () => {
    const { window, fetchMock } = makeWindow2();
    const a = window.document.createElement("a");
    a.setAttribute("href", "pricing.html");
    a.textContent = "Pricing";
    window.document.body.appendChild(a);
    a.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe(PRICING_URL);
    // A fragment move on the shown page: the popstate guard must compare
    // against the final (clean) address, not the requested .html one.
    window.history.pushState({}, "", "/p/tutorsphere/pricing#top");
    window.dispatchEvent(new window.PopStateEvent("popstate", { state: {} }));
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("a throwing pushState (opaque iframe) still swaps the page", async () => {
    const { window, fetchMock } = makeWindow2();
    window.history.pushState = (() => {
      throw new Error("SecurityError: pushState in an opaque origin");
    }) as never;
    clickLink(window, 'a.btn-primary[href="/p/tutorsphere/tutors"]');
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(window.document.querySelector("h1")?.textContent).toBe("Find your tutor");
  });
});

describe("nav shim — opaque origin (sandboxed preview iframe)", () => {
  const PREVIEW_HOME = "https://blackwhole.online/api/preview/11111111-2222-3333-4444-555555555555?u=user-1&t=tok&page=";
  const PREVIEW_TUTORS = "https://blackwhole.online/api/preview/11111111-2222-3333-4444-555555555555?u=user-1&t=tok&page=tutors";

  function makeOpaqueWindow() {
    const body = `<h1>Home</h1><a href="${PREVIEW_TUTORS}">Find tutors</a><a href="https://example.com/out">Out</a>`;
    const dom = new JSDOM(
      `<!DOCTYPE html><html><head><title>Home</title></head><body>${body}</body></html>`,
      { url: PREVIEW_HOME, runScripts: "dangerously", pretendToBeVisual: true },
    );
    const { window } = dom;
    // The preview iframe is sandboxed without allow-same-origin: the
    // origin reads back as the string "null" while host stays real.
    // jsdom's Location.origin is non-configurable, so the shim is
    // installed with a Proxy location that reports origin "null" and
    // delegates every other property to the real location (so pushState
    // still updates what the shim reads back).
    const opaqueLocation = new Proxy(window.location, {
      get(target, prop) {
        if (prop === "origin") return "null";
        const value = Reflect.get(target, prop) as unknown;
        return typeof value === "function"
          ? (value as (...args: unknown[]) => unknown).bind(target)
          : value;
      },
    }) as Location;
    window.scrollTo = vi.fn() as never;
    window.HTMLElement.prototype.scrollIntoView = vi.fn() as never;
    const tutorsHtml = `<!DOCTYPE html><html><head><title>Tutors</title></head><body><h1>Tutors page</h1></body></html>`;
    const fetchMock = vi.fn(async (input: unknown) => {
      const raw = typeof input === "string" ? input : String((input as { href?: string }).href ?? input);
      const href = raw.split("#")[0];
      if (href === PREVIEW_TUTORS) {
        return {
          ok: true,
          status: 200,
          url: href,
          headers: { get: () => "text/html; charset=utf-8" },
          text: async () => tutorsHtml,
        };
      }
      return {
        ok: false,
        status: 404,
        url: href,
        headers: { get: () => "text/html" },
        text: async () => "not found",
      };
    });
    window.fetch = fetchMock as never;
    install(window, opaqueLocation);
    return { window, fetchMock, opaqueLocation };
  }

  it("same-host preview links still swap in place under an opaque origin", async () => {
    const { window, fetchMock, opaqueLocation } = makeOpaqueWindow();
    expect(opaqueLocation.origin).toBe("null");
    clickLink(window, `a[href="${PREVIEW_TUTORS}"]`);
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(window.document.querySelector("h1")?.textContent).toBe("Tutors page");
  });

  it("a cross-host link is still not intercepted under an opaque origin", async () => {
    const { window, fetchMock } = makeOpaqueWindow();
    clickLink(window, 'a[href="https://example.com/out"]');
    await flush(50);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

// Regression tests for the 2026-12-08 round-3 live verification. The
// round-2 shim passed its own simulation, but live clicks proved three
// remaining failures: (1) a hub link pointing at the page already shown
// (logo on /, "Book a tutor" on /tutors) full-loaded because
// shouldIntercept rejected same-URL links, and after that full load every
// later click full-loaded too; (2) page scripts read window.location
// during init, but the shim swapped the document BEFORE moving the
// address, so an inline script saw the previous page's URL (external
// scripts only escaped this by executing asynchronously, after the
// pushState); (3) a plain GET search form submitted natively and
// full-loaded, and the agent's location.href submit handler could not be
// intercepted at all.
describe("nav shim — round-3: same-URL links, URL-first swap, GET forms", () => {
  const HOME3 = `<!DOCTYPE html><html><head><base data-bw-base="/p/tutorsphere/" data-bw-slug="tutorsphere" data-bw-file="/index.html"><title>Home</title></head><body><h1>Home</h1><a href="/p/tutorsphere/" class="brand">TutorSphere</a><a href="/p/tutorsphere/tutors" class="btn btn-primary">Book a tutor</a><form method="get" action="/p/tutorsphere/tutors"><input name="q" value="Physics"><button type="submit">Search</button></form></body></html>`;
  // The swapped-in page records the URL its inline script saw at init
  // time — the exact signal a query-param page (tutors.js readParams,
  // tutor-profile.js getParam("id")) depends on.
  const TUTORS3 = `<!DOCTYPE html><html><head><base data-bw-base="/p/tutorsphere/" data-bw-slug="tutorsphere" data-bw-file="/tutors.html"><title>Tutors</title></head><body><h1>All tutors</h1><script>window.__seenSearch = window.location.search; window.__seenPath = window.location.pathname;</script><a href="/p/tutorsphere/tutors">Find tutors</a><a href="/p/tutorsphere/">Home</a></body></html>`;
  const PAGES3: Record<string, string> = {
    "https://blackwhole.online/p/tutorsphere/": HOME3,
    "https://blackwhole.online/p/tutorsphere/tutors": TUTORS3,
  };

  function makeWindow3(url: string, html: string) {
    const dom = new JSDOM(html, { url, runScripts: "dangerously", pretendToBeVisual: true });
    const { window } = dom;
    window.scrollTo = vi.fn() as never;
    window.HTMLElement.prototype.scrollIntoView = vi.fn() as never;
    const fetchMock = vi.fn(async (input: unknown) => {
      const raw =
        typeof input === "string" ? input : String((input as { href?: string }).href ?? input);
      const href = raw.split("#")[0];
      // A search submit lands on /tutors?q=Physics: the page is the
      // tutors document, the query rides along in the response URL.
      const key = href.split("?")[0];
      const text = PAGES3[key];
      if (!text) {
        return {
          ok: false,
          status: 404,
          url: href,
          headers: { get: () => "text/html" },
          text: async () => "not found",
        };
      }
      return {
        ok: true,
        status: 200,
        url: href,
        headers: { get: () => "text/html; charset=utf-8" },
        text: async () => text,
      };
    });
    window.fetch = fetchMock as never;
    install(window);
    return { window, fetchMock };
  }

  it("a same-URL click swaps in place and does not push a duplicate history entry", async () => {
    const { window, fetchMock } = makeWindow3(TUTORS_URL, TUTORS3);
    const beforeLen = window.history.length;
    const probe = window.document.querySelector("h1");
    clickLink(window, 'a[href="/p/tutorsphere/tutors"]');
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // The document re-rendered (the old h1 is detached) even though the
    // content is identical — the swap happened, not a full load.
    expect(window.document.contains(probe)).toBe(false);
    expect(window.document.querySelector("h1")?.textContent).toBe("All tutors");
    expect(window.location.href).toBe(TUTORS_URL);
    expect(window.history.length).toBe(beforeLen);
  });

  it("a same-URL link differing only by fragment still scrolls natively (no fetch)", async () => {
    const { window, fetchMock } = makeWindow3(HOME_URL, HOME3);
    const a = window.document.createElement("a");
    a.setAttribute("href", "/p/tutorsphere/#list");
    a.textContent = "List";
    window.document.body.appendChild(a);
    a.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    await flush(50);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a swapped-in page's inline script sees the NEW URL, not the previous page's", async () => {
    const { window } = makeWindow3(HOME_URL, HOME3);
    clickLink(window, 'a.btn-primary[href="/p/tutorsphere/tutors"]');
    await flush(50);
    expect(window.location.href).toBe(TUTORS_URL);
    // The inline script on the tutors page ran during the swap; with the
    // old order (swap before pushState) it would have read the home
    // page's empty search and the wrong pathname.
    expect((window as unknown as { __seenSearch?: string }).__seenSearch).toBe("");
    expect((window as unknown as { __seenPath?: string }).__seenPath).toBe("/p/tutorsphere/tutors");
  });

  it("a plain GET search form submits in place to its action with the query", async () => {
    const { window, fetchMock } = makeWindow3(HOME_URL, HOME3);
    const form = window.document.querySelector("form") as HTMLFormElement;
    form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "https://blackwhole.online/p/tutorsphere/tutors?q=Physics",
    );
    expect(window.document.querySelector("h1")?.textContent).toBe("All tutors");
    expect(window.location.href).toBe("https://blackwhole.online/p/tutorsphere/tutors?q=Physics");
  });

  it("a GET form with its own submit handler keeps its behaviour (not hijacked)", async () => {
    const { window, fetchMock } = makeWindow3(HOME_URL, HOME3);
    const form = window.document.querySelector("form") as HTMLFormElement;
    form.addEventListener("submit", (ev) => ev.preventDefault());
    form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    await flush(50);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(window.location.href).toBe(HOME_URL);
  });

  it("a POST form is never hijacked", async () => {
    const { window, fetchMock } = makeWindow3(HOME_URL, HOME3);
    const form = window.document.querySelector("form") as HTMLFormElement;
    form.setAttribute("method", "post");
    form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    await flush(50);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

// Regression tests for the 2026-12-08 round-4 live measurement: the shim
// worked, but every swap paid a multi-second server round-trip (TTFB
// 1.5–5.7 s, no browser caching of published HTML), so swaps showed
// stale content for seconds and about half the clicks fell back to a full
// page load. The hover-only prefetch almost never completed before the
// click. The fix warms the cache for the page's own links shortly after
// load (idle prefetch), and a hung fetch aborts after 15 s instead of
// stranding the visitor on stale content forever.
describe("nav shim — round-4: idle prefetch and fetch timeout", () => {
  const HOME4 = `<!DOCTYPE html><html><head><base data-bw-base="/p/tutorsphere/" data-bw-slug="tutorsphere" data-bw-file="/index.html"><title>Home</title></head><body><h1>Home</h1><a href="/p/tutorsphere/">Home</a><a href="/p/tutorsphere/tutors">Find tutors</a><a href="/p/tutorsphere/pricing">Pricing</a><a href="https://example.com/out">Out</a></body></html>`;

  function makeWindow4() {
    const dom = new JSDOM(HOME4, {
      url: HOME_URL,
      runScripts: "dangerously",
      pretendToBeVisual: true,
    });
    const { window } = dom;
    window.scrollTo = vi.fn() as never;
    window.HTMLElement.prototype.scrollIntoView = vi.fn() as never;
    const fetchMock = vi.fn(async (input: unknown) => {
      const raw =
        typeof input === "string" ? input : String((input as { href?: string }).href ?? input);
      const href = raw.split("#")[0];
      const text = PAGES[href];
      if (!text) {
        return {
          ok: false,
          status: 404,
          url: href,
          headers: { get: () => "text/html" },
          text: async () => "not found",
        };
      }
      return {
        ok: true,
        status: 200,
        url: href,
        headers: { get: () => "text/html; charset=utf-8" },
        text: async () => text,
      };
    });
    window.fetch = fetchMock as never;
    install(window);
    return { window, fetchMock };
  }

  it("warms the cache for the page's links without any hover, so the first click needs no fetch", async () => {
    const { window, fetchMock } = makeWindow4();
    // jsdom has no requestIdleCallback, so the setTimeout(1000)
    // fallback applies.
    await new Promise((r) => setTimeout(r, 1200));
    // Both in-scope links prefetched; the same-URL home link and the
    // external link are skipped.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map((c) => c[0]).sort()).toEqual([
      PRICING_URL,
      TUTORS_URL,
    ]);
    // The first click on a prefetched link swaps from the cache: no
    // further fetch at all.
    clickLink(window, 'a[href="/p/tutorsphere/tutors"]');
    await flush(50);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(window.document.querySelector("h1")?.textContent).toBe("All tutors");
  });

  it("aborts a hung fetch after 15 s and falls back instead of hanging", async () => {
    vi.useFakeTimers();
    try {
      const dom = new JSDOM(HOME4, {
        url: HOME_URL,
        runScripts: "dangerously",
        pretendToBeVisual: true,
      });
      const { window } = dom;
      window.scrollTo = vi.fn() as never;
      window.HTMLElement.prototype.scrollIntoView = vi.fn() as never;
      let seenSignals: Array<{ url: string; signal: AbortSignal | undefined }> = [];
      const fetchMock = vi.fn((input: unknown, init?: { signal?: AbortSignal }) => {
        const url = typeof input === "string" ? input : String((input as { href?: string }).href ?? input);
        seenSignals.push({ url, signal: init?.signal });
        // A fetch that never settles — but honours the abort signal,
        // as a real fetch does.
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        });
      });
      window.fetch = fetchMock as never;
      install(window);
      clickLink(window, 'a[href="/p/tutorsphere/tutors"]');
      // The click's fetch is in flight; the 15 s abort timer fires.
      await vi.advanceTimersByTimeAsync(15000);
      const clicked = seenSignals.find((s) => s.url === TUTORS_URL);
      expect(clicked?.signal?.aborted).toBe(true);
      // The abort rejects the fetch, the shim falls back to a full
      // navigation (jsdom cannot navigate, so the page simply does not
      // swap — the fallback path ran instead of hanging forever).
      expect(window.document.querySelector("h1")?.textContent).toBe("Home");
    } finally {
      vi.useRealTimers();
    }
  });
});
