// Watcher visitor tracker — mounts once at the app root.
// 1. Tracks every visitor (signed in or not): browser, OS, device, page view.
// 2. Checks ban status — banned visitors see the full-screen BannedScreen.
// 3. Installs a global error hook that reports JS errors to the Watcher.

import { useEffect, useRef, useState } from "react";
import { trackVisitor, reportWatcherError } from "@/lib/watcher.functions";
import { BannedScreen } from "./BannedScreen";

function currentUserId(): string | undefined {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && /^sb-.*-auth-token$/.test(k)) {
        const v = JSON.parse(localStorage.getItem(k) || "null");
        const id = v?.user?.id ?? v?.currentSession?.user?.id;
        if (typeof id === "string") return id;
      }
    }
  } catch {
    /* ignore */
  }
  return undefined;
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
    reportWatcherError({
      errorType,
      message: message.slice(0, 1000),
      stack: stack?.slice(0, 4000),
      url: typeof location !== "undefined" ? location.href.slice(0, 500) : undefined,
      sessionId: sessionId || undefined,
    }).catch(() => {});
  } catch {
    /* never break the page */
  }
}

export function VisitorTracker() {
  const [ban, setBan] = useState<{ reason: string; expiresAt: string | null } | null>(null);
  const installed = useRef(false);

  useEffect(() => {
    if (installed.current) return;
    installed.current = true;

    // 1. Track this visit.
    trackVisitor({
      userAgent: navigator.userAgent,
      url: location.href,
      userId: currentUserId(),
    })
      .then((res: unknown) => {
        const r = res as { sessionId?: string; banned?: boolean; banReason?: string | null; expiresAt?: string | null };
        if (r?.sessionId) sessionId = r.sessionId;
        if (r?.banned) setBan({ reason: r.banReason || "Restricted by Watcher", expiresAt: r.expiresAt || null });
      })
      .catch(() => {});

    // 2. Global error hooks → Watcher.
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
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  if (ban) return <BannedScreen reason={ban.reason} expiresAt={ban.expiresAt} />;
  return null;
}
