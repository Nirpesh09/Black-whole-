// Round-3 reproduction harness: replays the LIVE click sequences from the
// 2026-12-08 verification against the REAL served pages (prepareHtml over
// the REAL draft files from the TutorSphere workspace) with the REAL shim
// and the REAL page JS (data.js / app.js / tutors.js / dashboard.js).
// A click is recorded as IN-PLACE when the shim preventDefaults it and the
// document swaps to the target, and as FULL-LOAD when the click is not
// intercepted or the swap fails (the shim then falls back to a real
// navigation, which jsdom reports as an unimplemented navigation).
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { JSDOM, ResourceLoader, VirtualConsole } from "jsdom";
import { prepareHtml, fileCandidates } from "../site-platform.server";
import { inlinePreviewAssets, rewritePreviewLinks } from "../preview-links";
import { injectNavShim } from "../site-nav-shim";

const FIX = path.resolve(__dirname, "fixtures/spa-nav-round3");
const read = (name: string) => readFileSync(path.join(FIX, name), "utf-8");

const DRAFT: Record<string, string> = {
  "/index.html": read("index.html"),
  "/tutors.html": read("tutors.html"),
  "/pricing.html": read("pricing.html"),
  "/dashboard.html": read("dashboard.html"),
  "/tutor-profile.html": read("tutor-profile.html"),
  "/booking.html": read("booking.html"),
  "/css/styles.css": read("styles.css"),
  "/js/app.js": read("app.js"),
  "/js/data.js": read("data.js"),
  "/js/tutors.js": read("tutors.js"),
  "/js/dashboard.js": read("dashboard.js"),
  "/js/tutor-profile.js": read("tutor-profile.js"),
  "/js/booking.js": read("booking.js"),
};

const BASE = "/p/tutorsphere/";
const ORIGIN = "https://blackwhole.online";

function fileForPath(pathname: string): string | null {
  for (const c of fileCandidates(pathname)) {
    const hit = DRAFT[c] ?? DRAFT[c.toLowerCase()];
    if (typeof hit === "string") {
      return Object.keys(DRAFT).find((p) => p === c || p.toLowerCase() === c.toLowerCase()) ?? c;
    }
  }
  return null;
}

/** Serve a clean URL exactly like the platform does (301 .html -> clean). */
function serve(urlStr: string): { status: number; url: string; type: string; body: string } {
  const u = new URL(urlStr, ORIGIN);
  // Strip the site base, as handleSiteRequest does before pickFile.
  let pathname = u.pathname;
  if (pathname === "/p/tutorsphere") pathname = "/p/tutorsphere/";
  if (pathname.startsWith(BASE)) pathname = pathname.slice(BASE.length - 1);
  if (/\.html?$/i.test(pathname)) {
    const clean = pathname.replace(/\.html?$/i, "") || "/";
    const target = new URL(`${BASE.slice(0, -1)}${clean}`, ORIGIN);
    target.search = u.search;
    return serve(target.toString());
  }
  const file = fileForPath(pathname);
  if (!file) return { status: 404, url: u.toString(), type: "text/html", body: "not found" };
  const raw = DRAFT[file];
  const type = file.endsWith(".css")
    ? "text/css; charset=utf-8"
    : file.endsWith(".js")
      ? "text/javascript; charset=utf-8"
      : "text/html; charset=utf-8";
  if (!type.startsWith("text/html")) return { status: 200, url: u.toString(), type, body: raw };
  const html = prepareHtml(raw, { base: BASE, slug: "tutorsphere", filePath: file, files: DRAFT });
  return { status: 200, url: u.toString(), type, body: html };
}

/** Serve fixture bytes through jsdom 25's loader without making network requests. */
class FixtureResourceLoader extends ResourceLoader {
  constructor(private readonly lookup: (url: string) => string | null) {
    super();
  }

  override fetch(url: string) {
    const content = this.lookup(url);
    if (content === null) return null;
    return Object.assign(Promise.resolve(Buffer.from(content)), { abort() {} });
  }
}

function fixtureResources() {
  return new FixtureResourceLoader((url) => {
    const served = serve(url);
    return served.status === 200 ? served.body : null;
  });
}

function mockFetch() {
  return vi.fn(async (input: unknown) => {
    const raw =
      typeof input === "string" ? input : String((input as { href?: string }).href ?? input);
    const href = raw.split("#")[0];
    const r = serve(href);
    return {
      ok: r.status === 200,
      status: r.status,
      url: r.url,
      headers: { get: () => r.type },
      text: async () => (r.type.startsWith("text/html") ? inlineAssets(r.body) : r.body),
    };
  });
}

type Sim = {
  window: Window & typeof globalThis;
  dom: JSDOM;
  navigations: string[];
};

/** Load a served page fresh, exactly as a browser does after a full load. */
function loadPage(url: string): Sim {
  const served = serve(url);
  const navigations: string[] = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e: Error) => {
    if (/navigation/i.test(e.message)) navigations.push(e.message);
  });
  // Harness-only: inline the page's JS/CSS into the served HTML so the
  // test does not depend on jsdom subresource loading (which vitest's
  // jsdom environment may not route through the fixture loader). The
  // shim treats inline scripts exactly like external ones on a swap
  // (re-created from textContent), so swap behaviour is preserved.
  const inlined = inlineAssets(served.body);
  const dom = new JSDOM(inlined, {
    url: served.url,
    runScripts: "dangerously",
    resources: fixtureResources(),
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(window) {
      (window as unknown as { fetch: unknown }).fetch = mockFetch();
      window.scrollTo = (() => {}) as never;
      window.HTMLElement.prototype.scrollIntoView = (() => {}) as never;
    },
  });
  return { window: dom.window as unknown as Sim["window"], dom, navigations };
}

function inlineAssets(html: string): string {
  let out = html;
  for (const [file, content] of Object.entries(DRAFT)) {
    if (!file.endsWith(".js") && !file.endsWith(".css")) continue;
    const url = `${BASE.slice(0, -1)}${file}`;
    if (file.endsWith(".js")) {
      out = out.split(`<script src="${url}"></script>`).join(`<script>\n${content}\n</script>`);
    } else {
      out = out
        .split(`<link rel="stylesheet" href="${url}">`)
        .join(`<style>\n${content}\n</style>`);
    }
  }
  return out;
}

const flush = async (ms = 60) => new Promise((r) => setTimeout(r, ms));

async function waitLoad(sim: Sim) {
  const { window } = sim;
  if (window.document.readyState === "complete") return;
  await new Promise<void>((resolve) => {
    const done = () => resolve();
    window.addEventListener("load", done, { once: true });
    setTimeout(done, 3000);
  });
  await flush(50);
}

function anchorByText(sim: Sim, text: string, nth = 0): Element {
  const matches = [...sim.window.document.querySelectorAll("a")].filter((a) =>
    (a.textContent ?? "").trim().includes(text),
  );
  if (!matches[nth]) throw new Error(`no link with text ${JSON.stringify(text)} (#${nth})`);
  return matches[nth];
}

/** Click a link; returns "swap" when the shim intercepted and the document changed. */
async function click(sim: Sim, el: Element): Promise<"swap" | "full-load"> {
  // A swap replaces the body's children, so a node captured before the
  // click is detached afterwards — this detects a swap even when the new
  // page renders identical content (a same-URL re-render), where a
  // title/body comparison would wrongly report "full-load".
  const probe =
    sim.window.document.querySelector("header") ?? sim.window.document.body.firstElementChild;
  const ev = new sim.window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
  el.dispatchEvent(ev);
  await flush(80);
  const swapped = !!probe && !sim.window.document.contains(probe);
  if (ev.defaultPrevented && swapped) return "swap";
  return "full-load";
}

describe("round-3 live-sequence reproduction (real served pages + real shim)", () => {
  it("replays the TutorSphere live chain and reports swap vs full-load per click", async () => {
    const sim = loadPage(`${ORIGIN}/p/tutorsphere/`);
    await waitLoad(sim);
    const results: Array<[string, string]> = [];
    const step = async (label: string, el: Element) => {
      const outcome = await click(sim, el);
      results.push([
        label,
        `${outcome} -> ${sim.window.location.pathname}${sim.window.location.search}`,
      ]);
    };
    // The in-place chain from the live verification.
    await step(
      "header Find tutors",
      sim.window.document.querySelector('nav a[href="/p/tutorsphere/tutors"]')!,
    );
    await step(
      "tutor card",
      sim.window.document.querySelector("#tutors-grid a, .tutor-card-body")!,
    );
    await step("Book Ananya", anchorByText(sim, "Book Ananya"));
    // The live chain's "View in my dashboard" link only renders after a
    // booking is confirmed (booking.js success message); the header "My
    // lessons" link exercises the same booking -> dashboard swap.
    await step("header My lessons", anchorByText(sim, "My lessons"));
    // The dashboard footer has no subject links (only Home / Find tutors
    // / Pricing), so the subject-filter click runs from the tutors page,
    // whose footer carries Mathematics — and it is a same-page,
    // different-query swap, which must re-render with the filter applied.
    await step(
      "header Find tutors",
      sim.window.document.querySelector('nav a[href="/p/tutorsphere/tutors"]')!,
    );
    await step(
      "footer Mathematics",
      [...sim.window.document.querySelectorAll("footer a")].find(
        (a) => (a.textContent ?? "").trim() === "Mathematics",
      )!,
    );
    await step(
      "header Pricing",
      sim.window.document.querySelector('nav a[href="/p/tutorsphere/pricing"]')!,
    );
    await step("pricing Book a single lesson", anchorByText(sim, "Book a single lesson"));
    await step(
      "footer Home",
      [...sim.window.document.querySelectorAll("footer a")].find(
        (a) => (a.textContent ?? "").trim() === "Home",
      )!,
    );
    // The full-load group from the live verification (reordered so each
    // step runs from the page it belongs to): the hero link and the header
    // CTA both live on the home page, so the logo returns home between
    // them. With the round-3 fixes every one of these must swap.
    await step("hero Browse all tutors", anchorByText(sim, "Browse all tutors"));
    await step("logo", sim.window.document.querySelector("a.brand")!);
    await step(
      "header Book a tutor CTA",
      sim.window.document.querySelector("header a.btn-primary")!,
    );
    // eslint-disable-next-line no-console
    console.log(results.map(([l, r]) => `${l}: ${r}`).join("\n"));
    // The whole chain must swap; the full-load group is the bug under test.
    expect(results.every(([, r]) => r.startsWith("swap"))).toBe(true);
  }, 30000);

  it("same-URL click: on /tutors, the header Find-tutors link swaps in place (no duplicate history entry)", async () => {
    const sim = loadPage(`${ORIGIN}/p/tutorsphere/tutors`);
    await waitLoad(sim);
    expect(sim.window.location.pathname).toBe("/p/tutorsphere/tutors");
    const beforeLen = sim.window.history.length;
    // The header "Find tutors" link points at the page already shown;
    // the tutors page has no btn-primary CTA, so this is the same-URL
    // hub link for this fixture.
    const link = sim.window.document.querySelector('nav a[href="/p/tutorsphere/tutors"]')!;
    const outcome = await click(sim, link);
    // eslint-disable-next-line no-console
    console.log("same-URL Find tutors click:", outcome, "->", sim.window.location.pathname);
    expect(outcome).toBe("swap");
    expect(sim.window.history.length).toBe(beforeLen);
  }, 30000);

  it("after a full load, different-URL clicks still swap (shim survives)", async () => {
    // Fresh document, as after a real full navigation to /tutors.
    const sim = loadPage(`${ORIGIN}/p/tutorsphere/tutors`);
    await waitLoad(sim);
    const home = await click(sim, sim.window.document.querySelector("a.brand")!);
    // eslint-disable-next-line no-console
    console.log("post-full-load logo -> Home:", home, "->", sim.window.location.pathname);
    expect(home).toBe("swap");
    const tutors = await click(
      sim,
      sim.window.document.querySelector('nav a[href="/p/tutorsphere/tutors"]')!,
    );
    // eslint-disable-next-line no-console
    console.log("post-full-load Find tutors:", tutors, "->", sim.window.location.pathname);
    expect(tutors).toBe("swap");
    const card = await click(
      sim,
      sim.window.document.querySelector("#tutors-grid a, .tutor-card-body")!,
    );
    // eslint-disable-next-line no-console
    console.log("post-full-load tutor card:", card, "->", sim.window.location.pathname);
    expect(card).toBe("swap");
  }, 30000);
});

describe("round-3 preview swap keeps styling", () => {
  it("swapped-in preview pages keep their stylesheet link (real draft + real rewrite)", async () => {
    const PID = "e29450d7-fa8f-4755-9c9b-46b51a44693b";
    const UID = "00000000-0000-4000-8000-000000000001";
    const TOK = "test-token";
    const linkOpts = { projectId: PID, userId: UID, token: TOK, xray: false };
    const previewServe = (page: string): string => {
      const draft = page === "" ? DRAFT["/index.html"] : (DRAFT[`/${page}.html`] ?? "");
      const current = page === "" ? "/index.html" : `/${page}.html`;
      // Mirrors the preview route: inline assets first (the round-3 fix),
      // then rewrite the remaining links to preview URLs.
      return injectNavShim(
        rewritePreviewLinks(inlinePreviewAssets(draft, DRAFT, current), {
          ...linkOpts,
          currentPage: current,
        }),
        `/api/preview/${PID}`,
      );
    };
    const homeHtml = previewServe("");
    const cssText = DRAFT["/css/styles.css"];
    const previewResources = new FixtureResourceLoader((url) => {
      const page = new URL(url, ORIGIN).searchParams.get("page") ?? "";
      if (page === "css/styles.css") return cssText;
      if (page.startsWith("js/")) return DRAFT[`/${page}`] ?? null;
      return null;
    });
    const fetchMock = vi.fn(async (input: unknown) => {
      const raw =
        typeof input === "string" ? input : String((input as { href?: string }).href ?? input);
      const u = new URL(raw, ORIGIN);
      const page = u.searchParams.get("page") ?? "";
      const html = previewServe(page);
      return {
        ok: true,
        status: 200,
        url: raw.split("#")[0],
        headers: { get: () => "text/html; charset=utf-8" },
        text: async () => html,
      };
    });
    const dom = new JSDOM(homeHtml, {
      url: `${ORIGIN}/api/preview/${PID}?u=${UID}&t=${TOK}`,
      runScripts: "dangerously",
      resources: previewResources,
      pretendToBeVisual: true,
      beforeParse(window) {
        (window as unknown as { fetch: unknown }).fetch = fetchMock;
        window.scrollTo = (() => {}) as never;
        window.HTMLElement.prototype.scrollIntoView = (() => {}) as never;
      },
    });
    const { window } = dom;
    await new Promise<void>((resolve) => {
      if (window.document.readyState === "complete") resolve();
      else {
        window.addEventListener("load", () => resolve(), { once: true });
        setTimeout(resolve, 3000);
      }
    });
    await flush(80);
    const beforeSheets = window.document.styleSheets.length;
    const beforeLink = window.document
      .querySelector('link[rel="stylesheet"]')
      ?.getAttribute("href");
    const nav = window.document.querySelector('nav a[href*="page=tutors"]') as HTMLElement;
    expect(nav).not.toBeNull();
    const ev = new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    nav.dispatchEvent(ev);
    await flush(150);
    const afterLink = window.document.querySelector('link[rel="stylesheet"]')?.getAttribute("href");
    const afterSheets = window.document.styleSheets.length;
    // The inlined stylesheet the round-3 fix guarantees: the swapped-in
    // page carries its CSS in a <style> element, so it renders styled
    // even when the <link> fetch never completes (jsdom under vitest does
    // not load subresources, so styleSheets stays 0 here — the <style>
    // content is the assertion that survives the harness).
    const afterStyle = window.document.querySelector("style")?.textContent ?? "";
    // eslint-disable-next-line no-console
    console.log(
      "preview swap: before link",
      beforeLink,
      "sheets",
      beforeSheets,
      "| after link",
      afterLink,
      "sheets",
      afterSheets,
      "| prevented",
      ev.defaultPrevented,
      "| inlined style chars",
      afterStyle.length,
    );
    expect(ev.defaultPrevented).toBe(true);
    // The round-3 fix inlines the stylesheet, so the swapped-in page has
    // NO <link> left to fetch — the <style> carries the CSS instead.
    expect(afterLink).toBeUndefined();
    expect(afterStyle).toContain(":root");
    expect(afterStyle.length).toBeGreaterThan(1000);
  }, 30000);
});
