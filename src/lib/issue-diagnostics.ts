// Live client-side diagnostics for the "Report an issue" flow.
//
// This module watches the page while the user browses: it records JS errors,
// unhandled promise rejections, failed network requests and console.error
// calls into a small in-memory ring buffer. When the user opens the issue
// reporter (or hits the crash screen), runLiveSelfCheck() packages everything
// into a diagnosis that is sent along with their report — so the website
// analyses the problem live, before a human ever looks at it.

export interface DiagEvent {
  t: number;
  kind: "error" | "rejection" | "fetch-fail" | "console-error";
  message: string;
}

export interface LiveDiagnosis {
  pageUrl: string;
  userAgent: string;
  viewport: string;
  online: boolean;
  apiHealth: { ok: boolean; ms: number } | null;
  recentErrors: DiagEvent[];
  failedRequests: DiagEvent[];
  summary: string;
}

const MAX_EVENTS = 60;
const events: DiagEvent[] = [];
let installed = false;

function push(e: DiagEvent) {
  events.push(e);
  if (events.length > MAX_EVENTS) events.shift();
}

/** Install global listeners. Safe to call multiple times; no-ops off-browser. */
export function installIssueDiagnostics(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;

  window.addEventListener("error", (ev) => {
    push({
      t: Date.now(),
      kind: "error",
      message: String((ev as ErrorEvent).message || "window.onerror").slice(0, 500),
    });
  });

  window.addEventListener("unhandledrejection", (ev) => {
    const r: unknown = (ev as PromiseRejectionEvent).reason;
    const msg = r instanceof Error ? `${r.name}: ${r.message}` : String(r);
    push({ t: Date.now(), kind: "rejection", message: msg.slice(0, 500) });
  });

  // Record failed network requests (5xx or network failure).
  const origFetch = window.fetch.bind(window);
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const label =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    try {
      const res = await origFetch(input, init);
      if (res.status >= 500) {
        push({ t: Date.now(), kind: "fetch-fail", message: `${res.status} ${label}`.slice(0, 300) });
      }
      return res;
    } catch (err) {
      push({ t: Date.now(), kind: "fetch-fail", message: `network-fail ${label}`.slice(0, 300) });
      throw err;
    }
  }) as typeof window.fetch;

  // Record console.error calls (excluding our own boundary logging).
  const origErr = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    try {
      const msg = args
        .map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : String(a)))
        .join(" ")
        .slice(0, 500);
      if (!msg.includes("ErrorBoundary caught")) {
        push({ t: Date.now(), kind: "console-error", message: msg });
      }
    } catch {
      /* never break the page for diagnostics */
    }
    origErr(...args);
  };
}

// Auto-install on import in the browser so coverage starts at app boot
// (the error boundary and the report page both import this module).
if (typeof window !== "undefined") installIssueDiagnostics();

/**
 * Run the website's live self-analysis: pings its own API, counts recent
 * page errors / failed requests, and returns a plain-language summary plus
 * the raw events. This is the "website analyses first" step.
 */
export async function runLiveSelfCheck(): Promise<LiveDiagnosis> {
  const now = Date.now();
  const recent = events.filter((e) => now - e.t < 10 * 60 * 1000);
  const failedRequests = recent.filter((e) => e.kind === "fetch-fail");
  const pageErrors = recent.filter((e) => e.kind !== "fetch-fail");

  let apiHealth: { ok: boolean; ms: number } | null = null;
  try {
    const t0 = performance.now();
    const res = await fetch("/api/health", { cache: "no-store" });
    apiHealth = { ok: res.ok, ms: Math.round(performance.now() - t0) };
  } catch {
    apiHealth = { ok: false, ms: -1 };
  }

  const parts: string[] = [];
  parts.push(apiHealth.ok ? `Site API: OK (${apiHealth.ms}ms)` : "Site API: UNREACHABLE");
  parts.push(
    pageErrors.length > 0
      ? `${pageErrors.length} page error(s) in the last 10 min`
      : "no page errors in the last 10 min",
  );
  parts.push(
    failedRequests.length > 0
      ? `${failedRequests.length} failed request(s)`
      : "no failed requests",
  );
  parts.push(navigator.onLine ? "network: online" : "network: OFFLINE");

  return {
    pageUrl: typeof location !== "undefined" ? location.href : "",
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 200) : "",
    viewport:
      typeof window !== "undefined" ? `${window.innerWidth}x${window.innerHeight}` : "",
    online: typeof navigator !== "undefined" ? navigator.onLine : true,
    apiHealth,
    recentErrors: pageErrors,
    failedRequests,
    summary: parts.join(" · "),
  };
}
