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

function install(window: TestWindow) {
  (window as unknown as { eval: (s: string) => void }).eval(BW_NAV_SHIM_SCRIPT);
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
      <a href="/p/tutorsphere/" id="same">S</a>
      <form data-bw-form="contact"><button type="submit" id="submit">Send</button></form>`;
    clickLink(window, "#meta", { metaKey: true });
    clickLink(window, "#blank");
    clickLink(window, "#dl");
    clickLink(window, "#ext");
    clickLink(window, "#frag");
    clickLink(window, "#pdf");
    clickLink(window, "#same");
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
