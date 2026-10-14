// Watcher visitor tracker — mounts once at the app root.
// 1. Tracks every visitor (signed in or not): browser, OS, device, page view.
// 2. Tracks every page view (route, load time, time on page) across SPA navigations.
// 3. Exposes window.__watcherTrackAction(action, meta) for key user actions.
// 4. Checks ban status — banned visitors see the full-screen BannedScreen.
// 5. Installs a global error hook that reports JS errors to the Watcher.

import { useEffect, useRef, useState } from "react";
import { trackVisitor, trackPageView, reportWatcherError } from "@/lib/watcher.functions";
import { BannedScreen } from "./BannedScreen";

function currentIdentity(): { userId?: string; email?: string; displayName?: string } {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && /^sb-.*-auth-token$/.test(k)) {
        const v = JSON.parse(localStorage.getItem(k) || "null");
        const user = v?.user ?? v?.currentSession?.user;
        if (user && typeof user.id === "string") {
          const md = user.user_metadata || {};
          return {
            userId: user.id,
            email: typeof user.email === "string" ? user.email : undefined,
            displayName:
              md.display_name || md.full_name || md.name || undefined,
          };
        }
      }
    }
  } catch {
    /* ignore */
  }
  return {};
}

const seenErrors = new Set<string>();
let sessionId: string | null = null;
let errorCount = 0;
const MAX_ERRORS_PER_LOAD = 8;

function sendError(errorType: "js_error" | "api_error" | "crash", message: string, stack?: string) {
  try {
    if (errorCount >= MAX_ERRORS_PER_LOAD) return;
    const key = `${errorType}|${message}`.slice(0, 300);
    if (seenErrors.has(key)) return;
    seenErrors.add(key);
    errorCount++;
    reportWatcherError({ data: {
      errorType,
      message: message.slice(0, 1000),
      stack: stack?.slice(0, 4000),
      url: typeof location !== "undefined" ? location.href.slice(0, 500) : undefined,
      sessionId: sessionId || undefined,
    } }).catch(() => {});
  } catch {
    /* never break the page */
  }
}

// ─── Page-view tracking ──────────────────────────────────────────────────────

let currentPath: string | null = null;
let pageStartTime = 0;

function measureLoadTime(): number | undefined {
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav && nav.loadEventEnd > 0) return Math.round(nav.loadEventEnd - nav.startTime);
    // Fallback: time since navigation start.
    const t = performance.now();
    return t > 0 && t < 600000 ? Math.round(t) : undefined;
  } catch {
    return undefined;
  }
}

function sendPageView(path: string, durationMs?: number) {
  try {
    if (!sessionId) return;
    const loadMs = durationMs === undefined ? measureLoadTime() : undefined;
    trackPageView({ data: {
      sessionId,
      path: path.slice(0, 300),
      referrer: typeof document !== "undefined" ? document.referrer.slice(0, 500) : undefined,
      loadTimeMs: loadMs,
      durationMs,
    } }).catch(() => {});
  } catch {
    /* never break the page */
  }
}

function onRouteChange() {
  const path = location.pathname + location.search;
  if (path === currentPath) return;
  // Close out the previous page with its duration.
  if (currentPath !== null && pageStartTime > 0) {
    sendPageView(currentPath, Math.round(performance.now() - pageStartTime));
  }
  currentPath = path;
  pageStartTime = performance.now();
  sendPageView(path);
}

// Monkey-patch history so SPA navigations are caught.
function patchHistory() {
  const origPush = history.pushState.bind(history);
  const origReplace = history.replaceState.bind(history);
  history.pushState = (...args: Parameters<typeof history.pushState>) => {
    origPush(...args);
    setTimeout(onRouteChange, 0);
  };
  history.replaceState = (...args: Parameters<typeof history.replaceState>) => {
    origReplace(...args);
    setTimeout(onRouteChange, 0);
  };
}

// ─── Key-action tracking ─────────────────────────────────────────────────────
// Exposed globally so any component can report: window.__watcherTrackAction("project_created", { projectId })

declare global {
  interface Window {
    __watcherTrackAction?: (action: string, meta?: Record<string, unknown>) => void;
    __watcherSessionId?: string | null;
  }
}

export function VisitorTracker() {
  const [ban, setBan] = useState<{ reason: string; expiresAt: string | null } | null>(null);
  const installed = useRef(false);

  useEffect(() => {
    if (installed.current) return;
    installed.current = true;

    // 1. Track this visit (identity hints help the admin Users page show names).
    const ident = currentIdentity();
    trackVisitor({ data: {
      userAgent: navigator.userAgent,
      url: location.href,
      userId: ident.userId,
      displayName: ident.displayName,
      userEmail: ident.email,
    } })
      .then((res: unknown) => {
        const r = res as { sessionId?: string; banned?: boolean; banReason?: string | null; expiresAt?: string | null };
        if (r?.sessionId) {
          sessionId = r.sessionId;
          window.__watcherSessionId = r.sessionId;
        }
        if (r?.banned) setBan({ reason: r.banReason || "Restricted by Watcher", expiresAt: r.expiresAt || null });
        // First page view once we have a session.
        onRouteChange();
      })
      .catch(() => {});

    // 2. SPA route tracking.
    patchHistory();
    window.addEventListener("popstate", onRouteChange);
    // Fallback poll for router-driven changes that bypass history patching.
    const poll = setInterval(onRouteChange, 2000);
    window.addEventListener("beforeunload", () => {
      if (currentPath !== null && pageStartTime > 0 && sessionId) {
        try {
          const payload = JSON.stringify({
            sessionId,
            path: currentPath.slice(0, 300),
            durationMs: Math.round(performance.now() - pageStartTime),
          });
          // Best-effort beacon; server fn endpoint is POST /_serverFn or similar — skip beacon,
          // the duration is already captured on next route change. Just clear state.
          void payload;
        } catch {
          /* ignore */
        }
      }
    });

    // 3. Global action helper.
    window.__watcherTrackAction = (action: string, meta?: Record<string, unknown>) => {
      try {
        if (!sessionId) return;
        // Dynamically import to avoid circulars; watcher.functions is client-safe (server fns).
        import("@/lib/watcher.functions").then((m) => {
          m.trackAction({ data: { sessionId: sessionId as string, action: action.slice(0, 100), path: location.pathname.slice(0, 300), meta: meta ? JSON.stringify(meta).slice(0, 2000) : undefined } }).catch(() => {});
        });
      } catch {
        /* ignore */
      }
    };

    // 4. Global error hooks → Watcher.
    const onError = (e: ErrorEvent) => {
      sendError("js_error", e.message || "Unknown JS error", e.error?.stack);
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason;
      const msg = r instanceof Error ? r.message : String(r ?? "Unhandled rejection");
      const stack = r instanceof Error ? r.stack : undefined;
      sendError("js_error", msg, stack);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      clearInterval(poll);
      window.removeEventListener("popstate", onRouteChange);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  if (ban) return <BannedScreen reason={ban.reason} expiresAt={ban.expiresAt} />;
  return null;
}
