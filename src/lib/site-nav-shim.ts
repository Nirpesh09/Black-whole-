// ---------------------------------------------------------------------------
// Client-side navigation shim for published sites and the workspace preview.
//
// The complaint that started this: every click inside a generated site is a
// full document reload, so the site feels like a set of disconnected pages
// instead of one app. The serving layer injects this script into every
// served page (see prepareHtml, and the preview route). It intercepts
// same-site link clicks, fetches the target page, swaps the document in
// place and moves the history — no reload, no re-download of the shared
// CSS/JS (they come from the browser cache).
//
// Correctness rules (all of them are load-bearing):
// - Scripts on the new page DO re-run: the swap re-creates every <script>
//   in the new document (external ones with async=false, so data.js still
//   runs before the page script that reads it). A naive innerHTML swap
//   would leave the tutors page empty, because its cards are rendered by
//   script on load.
// - Pages that init on DOMContentLoaded get a synthetic DOMContentLoaded
//   after the swap, so that pattern works too. Trade-off, stated plainly:
//   listeners registered by the PREVIOUS page also fire again; a listener
//   that only touches the DOM re-runs harmlessly on the new DOM, but a
//   window-level listener (scroll, resize) added inside DOMContentLoaded
//   is added a second time. Agent pages bind to the DOM, not the window,
//   so this is the right trade.
// - Back/forward work (popstate re-swaps from the cache, scroll restored;
//   a fragment-only popstate never re-fetches the page).
// - Opaque origins: the workspace preview iframe is sandboxed without
//   allow-same-origin, so location.origin is the string "null" while
//   location.host is still the real host. Same-site is therefore decided
//   by host under an opaque origin (see sameSite), and the preview route
//   answers the shim's fetch with Access-Control-Allow-Origin: null —
//   without that header the fetch is a cross-origin read and the browser
//   rejects it, so every preview click falls back to a full load. In an
//   opaque frame history.pushState throws (a SecurityError), which the
//   existing try/catch already swallows: the page still swaps in place,
//   only the address bar keeps the previous ?page= URL.
// - Any fetch/parse failure falls back to a normal full navigation — a
//   failed swap never strands the visitor.
// - Forms, external links, target=_blank, download links, fragment-only
//   links and links marked data-bw-no-spa are NEVER intercepted.
// - Hover prefetch (80ms, skipped on save-data) warms the cache, and an
//   idle prefetch shortly after load warms every in-scope link on the
//   page — that is what makes the FIRST click feel instant, because
//   published HTML is not browser-cached and the first fetch of each
//   URL would otherwise pay the full server round-trip.
// - A hung fetch aborts after 15 s and falls back to a full navigation
//   instead of stranding the visitor on stale content forever.
//
// Browser-safe: no imports, no TypeScript syntax inside the script string
// (it is injected verbatim into served HTML), no "</script" sequence.
// ---------------------------------------------------------------------------

/**
 * The shim, as one plain-JS IIFE. Written as a template literal so the
 * serving layer can inject it verbatim; it contains no backticks and no
 * ${...} sequences, so nothing is interpolated.
 */
export const BW_NAV_SHIM_SCRIPT: string = `(function () {
  if (window.__bwNav) return;
  if (!window.fetch || !window.DOMParser || !window.history || !window.history.pushState) return;
  window.__bwNav = 1;
  var scriptEl = document.currentScript;
  var baseEl = document.querySelector("base[data-bw-base]");
  var SCOPE = (scriptEl && scriptEl.getAttribute("data-bw-nav-scope")) ||
    (baseEl && baseEl.getAttribute("data-bw-base")) || "/";
  var cache = new Map();
  var inflight = new Map();
  var MAX_CACHE = 12;
  // Notify only the owning workspace frame, and send only the clean
  // route name — never the signed preview URL or its credentials.
  function notifyPreviewRoute(url) {
    if (SCOPE.indexOf("/api/preview/") !== 0 || window.parent === window) return;
    try {
      var parsed = new URL(url, location.href);
      if (parsed.pathname !== SCOPE) return;
      var route = parsed.searchParams.get("page") || "";
      window.parent.postMessage({ type: "bw-preview-route", route: route.charAt(0) === "/" ? route : "/" + route }, "*");
    } catch (e) {}
  }
  // Path+search of the document currently shown (no hash). The popstate
  // handler compares against this so a fragment-only move never re-fetches.
  var currentPath = location.pathname + location.search;
  var NON_HTML_EXT = /\\.(css|js|mjs|json|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|mp4|webm|pdf|zip|txt|xml|map)$/i;

  function sameSite(url) {
    // A sandboxed preview iframe (no allow-same-origin) has an opaque
    // origin: location.origin is the string "null". Comparing origins
    // would reject every same-site link, so under an opaque origin
    // same-site means same host (and protocol). On a published site the
    // origin is real and the strict comparison applies.
    if (!location.origin || location.origin === "null") {
      return url.protocol === location.protocol && url.host === location.host;
    }
    return url.origin === location.origin;
  }

  function inScope(url) {
    return sameSite(url) && url.pathname.indexOf(SCOPE) === 0;
  }

  function shouldIntercept(a, ev) {
    if (ev.defaultPrevented) return null;
    if (typeof ev.button === "number" && ev.button !== 0) return null;
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return null;
    var href = a.getAttribute("href");
    if (!href || href.charAt(0) === "#") return null;
    if (a.hasAttribute("download")) return null;
    var target = a.getAttribute("target");
    if (target && target !== "_self") return null;
    if (a.hasAttribute("data-bw-no-spa")) return null;
    var url;
    try { url = new URL(href, location.href); } catch (e) { return null; }
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!inScope(url)) return null;
    if (NON_HTML_EXT.test(url.pathname)) return null;
    // A link to the page already shown, differing only by fragment, is a
    // native fragment scroll — let the browser do it (no reload, no fetch).
    // But a click on the EXACT same URL (logo, a hub CTA like "Book a
    // tutor" pointing at /tutors while already on /tutors) must still
    // swap in place: returning null here made those links full-load, and
    // after a full load the shim restarts from scratch. The duplicate
    // history entry is avoided in navigate(), which skips pushState when
    // the target path+search is already showing.
    if (
      url.pathname === location.pathname &&
      url.search === location.search &&
      url.hash &&
      url.hash !== location.hash
    )
      return null;
    return url;
  }

  function parse(text) {
    var doc = new DOMParser().parseFromString(text, "text/html");
    if (!doc || !doc.body) throw new Error("no body");
    return doc;
  }

  function load(url) {
    var key = url.href;
    var hit = cache.get(key);
    if (hit) return Promise.resolve({ url: hit.url, text: hit.text, doc: parse(hit.text) });
    var p = inflight.get(key);
    if (p) return p;
    // A hung fetch must not strand the visitor on stale content forever:
    // abort after 15 s and let the caller fall back to a full navigation.
    // (The server answers from the database on every request and published
    // HTML is not browser-cached, so a first fetch can legitimately take
    // seconds — the timeout is a safety net, not a deadline for a swap.)
    var controller = null;
    var timer = null;
    try {
      if (typeof AbortController !== "undefined") {
        controller = new AbortController();
        timer = setTimeout(function () {
          try { controller.abort(); } catch (e) {}
        }, 15000);
      }
    } catch (e) {}
    var fetchInit = { credentials: "same-origin", headers: { accept: "text/html" } };
    if (controller) fetchInit.signal = controller.signal;
    p = fetch(url.href, fetchInit)
      .then(function (res) {
        if (!res.ok) throw new Error("http " + res.status);
        var type = res.headers.get("content-type") || "";
        if (type && type.indexOf("text/html") === -1) throw new Error("not html");
        return res.text().then(function (text) { return { url: res.url || url.href, text: text }; });
      })
      .then(function (r) {
        if (cache.size >= MAX_CACHE) { var first = cache.keys().next().value; cache.delete(first); }
        cache.set(key, { url: r.url, text: r.text });
        return { url: r.url, text: r.text, doc: parse(r.text) };
      });
    inflight.set(key, p);
    p.then(function () { inflight.delete(key); if (timer) clearTimeout(timer); }, function () { inflight.delete(key); if (timer) clearTimeout(timer); });
    return p;
  }

  function runScripts(root) {
    var scripts = root.querySelectorAll("script");
    for (var i = 0; i < scripts.length; i++) {
      var old = scripts[i];
      if (old.hasAttribute("data-bw-nav")) continue;
      var fresh = document.createElement("script");
      for (var j = 0; j < old.attributes.length; j++) {
        var at = old.attributes[j];
        fresh.setAttribute(at.name, at.value);
      }
      if (old.src) { fresh.async = false; }
      else { fresh.textContent = old.textContent; }
      if (old.parentNode) old.parentNode.replaceChild(fresh, old);
    }
  }

  function swap(entry) {
    var doc = entry.doc;
    document.title = doc.title || document.title;
    document.head.innerHTML = doc.head.innerHTML;
    runScripts(document.head);
    document.body.innerHTML = doc.body.innerHTML;
    runScripts(document.body);
    try { document.dispatchEvent(new Event("DOMContentLoaded")); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent("bw:navigated", { detail: { url: entry.url } })); } catch (e) {}
  }

  function afterSwap(url) {
    if (url.hash) {
      var id = url.hash.slice(1);
      var el = null;
      try { el = id && document.getElementById(decodeURIComponent(id)); } catch (e) {}
      if (el) { el.scrollIntoView(); return; }
    }
    window.scrollTo(0, 0);
  }

  function navigate(url, push) {
    return load(url).then(function (entry) {
      // The address the browser actually shows, not the one that was
      // requested: a link the page wrote as "tutors.html" redirects to
      // the clean "/tutors", and the fragment-only popstate guard below
      // compares against the shown address. Using the requested URL here
      // left the two disagreeing, so a back/forward after such a link
      // re-fetched the page instead of recognising it as fragment-only.
      var finalUrl = url;
      try { finalUrl = new URL(entry.url); } catch (e) {}
      // Move the address FIRST, then swap the document: page scripts
      // read window.location when they init (query params, the current
      // tutor id), and they must see the NEW page's URL. Swapping first
      // left inline scripts reading the previous page's URL — external
      // scripts only escaped this because they execute asynchronously,
      // after the pushState that used to come last. A failed swap after
      // the push falls back to a full load of the same URL, so the
      // visitor is never stranded on the wrong address.
      var samePage =
        finalUrl.pathname + finalUrl.search === currentPath;
      if (push) {
        try { history.replaceState({ y: window.scrollY || 0 }, ""); } catch (e) {}
        currentPath = finalUrl.pathname + finalUrl.search;
        // Same page re-rendered (logo / hub CTA while already there):
        // pushing a duplicate entry would make Back return to the same
        // URL, so keep the current entry and only swap the document.
        if (!samePage) {
          // Keep the requested fragment in the address bar: fetch strips
          // it from the response URL, but the visitor asked for #list.
          var pushUrl = entry.url;
          if (url.hash && pushUrl.indexOf("#") === -1) pushUrl += url.hash;
          try { history.pushState({ y: 0 }, "", pushUrl); } catch (e) {}
        }
      } else {
        currentPath = finalUrl.pathname + finalUrl.search;
      }
      swap(entry);
      notifyPreviewRoute(finalUrl.href);
      afterSwap(url);
    });
  }

  document.addEventListener("click", function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
    if (!a) return;
    var url = shouldIntercept(a, ev);
    if (!url) return;
    ev.preventDefault();
    var href = url.href;
    navigate(url, true).catch(function () { window.location.href = href; });
  });

  // Plain GET forms (e.g. a search form with action="/tutors") navigate
  // in place like a link click: the browser's own GET submit is a full
  // page load, and the shim cannot intercept location.href assignments,
  // so a form that submits natively must be caught here. Forms with
  // their own JS handler (defaultPrevented) keep their behaviour, and
  // platform contact forms (data-bw-form) and opted-out forms
  // (data-bw-no-spa) are never hijacked. POST forms always reload.
  document.addEventListener("submit", function (ev) {
    var form = ev.target;
    if (!form || form.tagName !== "FORM") return;
    if (ev.defaultPrevented) return;
    if (form.hasAttribute("data-bw-no-spa")) return;
    if (form.hasAttribute("data-bw-form")) return;
    var method = (form.getAttribute("method") || "get").toLowerCase();
    if (method !== "get") return;
    var action = form.getAttribute("action");
    var url;
    try { url = new URL(action || "", location.href); } catch (e) { return; }
    if (url.protocol !== "http:" && url.protocol !== "https:") return;
    if (!inScope(url)) return;
    if (NON_HTML_EXT.test(url.pathname)) return;
    var data;
    try { data = new URLSearchParams(new FormData(form)); } catch (e) { return; }
    var qs = data.toString();
    var target = new URL(url.href);
    target.search = qs ? "?" + qs : "";
    target.hash = "";
    ev.preventDefault();
    navigate(target, true).catch(function () { window.location.href = target.href; });
  });

  window.addEventListener("popstate", function (ev) {
    var url;
    try { url = new URL(location.href); } catch (e) { return; }
    if (!inScope(url) || NON_HTML_EXT.test(url.pathname)) return;
    // A popstate whose path+search did not change is a fragment-only move
    // (hash change, e.g. a #top click the browser handled itself): there is
    // nothing to swap, and fetching the same page again would needlessly
    // re-run its scripts. The browser already scrolled to the fragment.
    if (url.pathname + url.search === currentPath) return;
    navigate(url, false).then(function () {
      var y = ev.state && typeof ev.state.y === "number" ? ev.state.y : 0;
      window.scrollTo(0, y);
    }).catch(function () { window.location.reload(); });
  });

  document.addEventListener("mouseover", function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
    if (!a) return;
    var url = shouldIntercept(a, { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false });
    if (!url) return;
    if (cache.has(url.href) || inflight.has(url.href)) return;
    if (navigator.connection && navigator.connection.saveData) return;
    setTimeout(function () {
      if (cache.has(url.href) || inflight.has(url.href)) return;
      load(url).catch(function () {});
    }, 80);
  });

  // Warm the cache for this page's own links shortly after load, so the
  // FIRST click on each one swaps from memory instead of waiting on the
  // network. This is what makes the first click feel instant: the server
  // answers every page fetch from the database and published HTML is not
  // browser-cached (Cache-Control: no-cache), so without this the first
  // click on each URL pays the full round-trip — seconds of stale content
  // on a slow origin. Hover prefetch (above) covers links the visitor
  // points at; this covers the rest, a few at a time, only when the
  // browser is idle, and never on save-data. A failed prefetch is
  // silent: the click just fetches normally.
  function prefetchVisible() {
    if (navigator.connection && navigator.connection.saveData) return;
    var links = document.querySelectorAll("a[href]");
    var n = 0;
    for (var i = 0; i < links.length && n < 8; i++) {
      var url = shouldIntercept(links[i], { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false });
      if (!url) continue;
      if (url.href === location.href) continue;
      if (cache.has(url.href) || inflight.has(url.href)) continue;
      n++;
      load(url).catch(function () {});
    }
  }
  if (typeof requestIdleCallback === "function") {
    requestIdleCallback(function () { prefetchVisible(); }, { timeout: 2000 });
  } else {
    setTimeout(prefetchVisible, 1000);
  }

  try { history.replaceState({ y: window.scrollY || 0 }, ""); } catch (e) {}
  notifyPreviewRoute(location.href);
})();`;

/**
 * Inject the nav shim into a served HTML document, just before </body>
 * (appended at the end when the document has no body close tag).
 * Idempotent: a document that already carries the shim is returned
 * unchanged. `scope` is the URL prefix navigation stays inside
 * ("/p/<slug>/" for a published site, "/api/preview/<id>" for the
 * workspace preview).
 */
export function injectNavShim(html: string, scope: string): string {
  if (html.includes("data-bw-nav")) return html;
  const safeScope = scope.replace(/"/g, "&quot;");
  const tag = `<script data-bw-nav data-bw-nav-scope="${safeScope}">\n${BW_NAV_SHIM_SCRIPT}\n</script>`;
  const close = html.search(/<\/body\s*>/i);
  if (close >= 0) return html.slice(0, close) + tag + html.slice(close);
  return html + tag;
}
