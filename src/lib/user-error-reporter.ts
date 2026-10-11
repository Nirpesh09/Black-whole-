// Real-user error reporter. Runs in every visitor's browser and silently sends
// any JS error, unhandled rejection, or server (5xx) failure to /api/report-error,
// which emails the owner (de-duplicated) so problems real users hit get fixed fast.
//
// Privacy: sends only the error text, stack, page URL, browser/screen, and the
// signed-in email if available. No form contents, no cookies, no tokens.

const ENDPOINT = "/api/report-error";
const MAX_PER_PAGE_LOAD = 6; // a render loop must not spam
const RECENT_MAX = 8;

let installed = false;
let sent = 0;
const seen = new Set<string>();
const recent: string[] = [];

function remember(line: string) {
  recent.push(`${new Date().toISOString().slice(11, 19)} ${line}`.slice(0, 300));
  if (recent.length > RECENT_MAX) recent.shift();
}

function currentUserEmail(): string | undefined {
  try {
    // Supabase stores the session in localStorage under sb-<ref>-auth-token.
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && /^sb-.*-auth-token$/.test(k)) {
        const v = JSON.parse(localStorage.getItem(k) || "null");
        const email = v?.user?.email ?? v?.currentSession?.user?.email;
        if (typeof email === "string") return email;
      }
    }
  } catch {
    /* ignore */
  }
  return undefined;
}

function report(kind: string, message: string, stack?: string) {
  try {
    if (sent >= MAX_PER_PAGE_LOAD) return;
    const key = `${kind}|${message}`.slice(0, 300);
    if (seen.has(key)) return;
    seen.add(key);
    sent++;

    const payload = JSON.stringify({
      kind,
      message: message.slice(0, 500),
      stack: stack?.slice(0, 2000),
      pageUrl: location.href.slice(0, 500),
      userAgent: navigator.userAgent.slice(0, 220),
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      userEmail: currentUserEmail(),
      recent: recent.slice(),
    });

    // sendBeacon survives page unloads; fall back to keepalive fetch.
    if (navigator.sendBeacon) {
      const ok = navigator.sendBeacon(ENDPOINT, new Blob([payload], { type: "application/json" }));
      if (ok) return;
    }
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* the reporter must never break the page */
  }
}

/** Install once, in the browser only. Safe to call repeatedly. */
export function installUserErrorReporter(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;

  window.addEventListener("error", (ev) => {
    const e = ev as ErrorEvent;
    // Resource load failures (img/script) arrive here without an Error object.
    const target = ev.target as (HTMLElement & { src?: string; href?: string }) | null;
    if (target && target !== (window as unknown) && (target.src || target.href)) {
      const url = target.src || target.href || "";
      // Only our own assets matter; third-party (ads, fonts) are not ours to fix.
      if (url.startsWith(location.origin)) {
        remember(`asset failed: ${url}`);
        report("asset-fail", `Asset failed to load: ${url}`);
      }
      return;
    }
    const msg = String(e.message || "window.onerror");
    remember(`error: ${msg}`);
    report("error", msg, e.error?.stack);
  });

  window.addEventListener("unhandledrejection", (ev) => {
    const r: unknown = (ev as PromiseRejectionEvent).reason;
    const msg = r instanceof Error ? `${r.name}: ${r.message}` : String(r);
    remember(`rejection: ${msg}`);
    report("rejection", msg, r instanceof Error ? r.stack : undefined);
  });

  // Our own API returning 5xx is always worth knowing about.
  const origFetch = window.fetch.bind(window);
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    try {
      const res = await origFetch(input, init);
      const isOurs = url.startsWith("/") || url.startsWith(location.origin);
      if (isOurs && res.status >= 500 && !url.includes(ENDPOINT)) {
        const path = url.replace(location.origin, "").split("?")[0];
        remember(`${res.status} ${path}`);
        report("server-5xx", `HTTP ${res.status} from ${path}`);
      }
      return res;
    } catch (err) {
      throw err;
    }
  }) as typeof window.fetch;
}

/** Called by the React error boundary so the crash screen is always reported. */
export function reportCrash(error: unknown): void {
  const e = error instanceof Error ? error : new Error(String(error));
  remember(`CRASH: ${e.message}`);
  report("crash", `${e.name}: ${e.message}`, e.stack);
}
