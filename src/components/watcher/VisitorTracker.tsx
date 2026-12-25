// Watcher visitor tracker — mounts once at the app root.
// 1. Checks the ban status for every visitor (no identity data sent).
// 2. Tracks visits/page views/errors ONLY after the visitor accepts
//    analytics cookies (same hasAnalyticsConsent() gate as PostHog).
// 3. Exposes window.__watcherTrackAction(action, meta) for key user actions.

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  trackVisitor,
  trackPageView,
  reportWatcherError,
  checkBanStatus,
} from "@/lib/watcher.functions";
import { hasAnalyticsConsent } from "@/components/ads/CookieBanner";
import { BannedScreen } from "./BannedScreen";
import {
  watcherRoute,
  watcherMessage,
  watcherReferrer,
  watcherAction,
} from "@/lib/watcher-privacy";

const seenErrors = new Set<string>();
let sessionId: string | null = null;
// Analytics consent gate (12.2): no visit, page view, action, or error
// is sent until the visitor accepts analytics cookies. The ban check is
// separate and runs regardless — it sends no identity data.
let analyticsAllowed = false;
let errorCount = 0;
const MAX_ERRORS_PER_LOAD = 8;

function sendError(errorType: "js_error" | "api_error" | "crash", message: string) {
  try {
    if (!analyticsAllowed) return;
    if (errorCount >= MAX_ERRORS_PER_LOAD) return;
    const safeMessage = watcherMessage(message);
    const key = `${errorType}|${safeMessage}`;
    if (seenErrors.has(key)) return;
    seenErrors.add(key);
    errorCount++;
    reportWatcherError({
      data: {
        errorType,
        message: safeMessage,
        url: typeof location !== "undefined" ? watcherRoute(location.pathname) : undefined,
        sessionId: sessionId || undefined,
      },
    }).catch(() => {});
  } catch {
    /* never break the page */
  }
}

// ─── Page-view tracking ──────────────────────────────────────────────────────

let currentPath: string | null = null;
let pageStartTime = 0;

function measureLoadTime(): number | undefined {
  try {
    const nav = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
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
    if (!analyticsAllowed || !sessionId) return;
    const loadMs = durationMs === undefined ? measureLoadTime() : undefined;
    trackPageView({
      data: {
        sessionId,
        path: watcherRoute(path),
        referrer: typeof document !== "undefined" ? watcherReferrer(document.referrer) : undefined,
        loadTimeMs: loadMs,
        durationMs,
      },
    }).catch(() => {});
  } catch {
    /* never break the page */
  }
}

function onRouteChange() {
  const path = watcherRoute(location.pathname);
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
let historyPatched = false;
function patchHistory() {
  if (historyPatched) return;
  historyPatched = true;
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

export function VisitorTracker({ children }: { children: ReactNode }) {
  const [ban, setBan] = useState<{ reason: string; expiresAt: string | null; networkOnly: boolean } | null>(null);
  const installed = useRef(false);

  useEffect(() => {
    if (installed.current) return;
    installed.current = true;

    // 1. Ban check — runs for every visitor, with or without analytics
    // consent. It sends no identity data: the server derives the IP hash
    // from the request and resolves the account from the session itself.
    let live = true;
    let checking = false;
    const checkAccess = async () => {
      if (checking || !live || document.visibilityState === "hidden") return;
      checking = true;
      try {
        const res = await checkBanStatus();
        if (!live) return;
        // A signed-out/expired token response must not clear a known ban.
        if (res.banned) setBan({ reason: "Your account or network is restricted.", expiresAt: res.expiresAt, networkOnly: !res.userId });
        else setBan((previous) => !previous || res.userId || previous.networkOnly ? null : previous);
      } catch {
        // Retain last known restriction; protected route also verifies access.
      } finally {
        checking = false;
      }
    };
    void checkAccess();
    const banPoll = window.setInterval(checkAccess, 15000);
    window.addEventListener("focus", checkAccess);
    window.addEventListener("pageshow", checkAccess);
    document.addEventListener("visibilitychange", checkAccess);

    // 2. Analytics tracking — only after the visitor accepts analytics
    // cookies (same gate as PostHog). Consent granted later in the
    // session starts tracking then; revoking it stops further sends.
    const startTracking = () => {
      if (sessionId) return; // already tracking
      analyticsAllowed = true;
      // Audit 2.1: no identity is sent — the server resolves it from the
      // session. (currentIdentity() was removed with the client-supplied
      // userId/displayName/userEmail fields.)
      let known: string | null = null;
      try {
        known = window.sessionStorage.getItem("bw_watch_sid");
      } catch {
        known = null;
      }
      const knownId =
        known && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(known)
          ? known
          : null;
      trackVisitor({
        data: {
          userAgent: navigator.userAgent,
          url: watcherRoute(location.pathname),
          ...(knownId ? { sessionId: knownId } : {}),
        },
      })
        .then((res: unknown) => {
          const r = res as { sessionId?: string };
          if (r?.sessionId) {
            sessionId = r.sessionId;
            window.__watcherSessionId = r.sessionId;
            try {
              window.sessionStorage.setItem("bw_watch_sid", r.sessionId);
            } catch {
              /* storage blocked: a new session starts next load */
            }
          }
          // First page view once we have a session.
          onRouteChange();
        })
        .catch(() => {});
    };
    if (hasAnalyticsConsent()) startTracking();
    const onConsent = () => {
      if (hasAnalyticsConsent()) startTracking();
      else analyticsAllowed = false;
    };
    window.addEventListener("warp:consent", onConsent);

    // 3. SPA route tracking.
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

    // 4. Global action helper.
    window.__watcherTrackAction = (action: string) => {
      try {
        if (!analyticsAllowed || !sessionId) return;
        // Dynamically import to avoid circulars; watcher.functions is client-safe (server fns).
        import("@/lib/watcher.functions").then((m) => {
          m.trackAction({
            data: {
              sessionId: sessionId as string,
              action: watcherAction(action),
              path: watcherRoute(location.pathname),
            },
          }).catch(() => {});
        });
      } catch {
        /* ignore */
      }
    };

    // 5. Global error hooks → Watcher (analytics-consented only, via sendError).
    const onError = (e: ErrorEvent) => {
      sendError("js_error", e.message || "Unknown JS error");
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason;
      const msg = r instanceof Error ? r.message : String(r ?? "Unhandled rejection");
      sendError("js_error", msg);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      live = false;
      installed.current = false;
      window.clearInterval(banPoll);
      window.removeEventListener("focus", checkAccess);
      window.removeEventListener("pageshow", checkAccess);
      document.removeEventListener("visibilitychange", checkAccess);
      clearInterval(poll);
      window.removeEventListener("popstate", onRouteChange);
      window.removeEventListener("warp:consent", onConsent);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  if (ban) return <BannedScreen reason={ban.reason} expiresAt={ban.expiresAt} />;
  return <>{children}</>;
}
