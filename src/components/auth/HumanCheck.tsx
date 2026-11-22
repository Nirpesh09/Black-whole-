// Cloudflare Turnstile for the sign-in / sign-up form.
//
// The site-wide gate already runs an invisible challenge, but a login form needs
// its own token: the server checks it with the same TURNSTILE_SECRET_KEY before
// it will look at a password.
//
// The site key comes from the parent (GlassAuth), which already fetches the
// gate config once: one fetch, one verdict. This component must never fetch
// the config a second time — two independent fetches can disagree (one fails,
// one succeeds) and strand the user with a required check that never renders
// while the form still blocks on a token.
//
// A failed load must never fail silently: if Cloudflare's script is blocked
// (a browser's tracking protection, an ad-blocker) or the widget never
// appears, the box says so and offers a retry — an empty box with dead
// buttons is the "login is fully broken" report.
//
// The watchdog must not cry wolf on a slow connection: on 4G the Turnstile
// script can take longer than 8s to arrive. It only declares failure once
// the script has settled (loaded with no widget, or failed to load) — while
// the script is still in flight it waits and re-checks instead.

import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: Record<string, unknown>,
      ) => string;
      reset: (id?: string) => void;
      // Same shape as the site gate's declaration (one global type).
      execute: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let scriptPromise: Promise<void> | null = null;

function loadTurnstile(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => {
      // A failed load must not poison the retry: drop the rejected
      // promise so the next attempt fetches the script again.
      scriptPromise = null;
      reject(new Error("turnstile failed to load"));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

export function HumanCheck({
  siteKey,
  onToken,
  onWidgetUnavailable,
  theme = "dark",
}: {
  // null = config still loading (parent is fetching); "" = not configured.
  siteKey: string | null;
  onToken: (token: string) => void;
  /**
   * Called once the check is genuinely unavailable in this browser (script
   * blocked or the widget never mounted), and again if the visitor chooses
   * to continue without it. The parent uses this to keep the sign-up paths
   * open; without it a blocked Cloudflare script locks the whole form.
   */
  onWidgetUnavailable?: () => void;
  theme?: "dark" | "light" | "auto";
}) {
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  // True when the widget could not be shown: script blocked, or the
  // iframe never appeared. Shows a retry instead of an empty box.
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // "pending" while the Turnstile script is still in flight. The watchdog
  // must not declare failure in that state — only once it settles.
  const scriptState = useRef<"pending" | "loaded" | "failed">("pending");

  useEffect(() => {
    if (!siteKey || !box.current) return;
    let cancelled = false;
    setFailed(false);
    scriptState.current = "pending";
    let timer: number | undefined;
    let checks = 0;
    // First check at 8s; while the script is still in flight, re-check
    // twice more (13s, 18s) before giving up, so a slow connection is
    // never mistaken for a blocked one.
    const checkWidget = () => {
      if (cancelled) return;
      if (box.current?.querySelector("iframe")) return;
      if (scriptState.current === "loaded" || scriptState.current === "failed") {
        setFailed(true);
        onToken("");
        onWidgetUnavailable?.();
        return;
      }
      checks += 1;
      if (checks >= 3) {
        setFailed(true);
        onToken("");
        onWidgetUnavailable?.();
        return;
      }
      timer = window.setTimeout(checkWidget, 5000);
    };
    timer = window.setTimeout(checkWidget, 8000);
    loadTurnstile()
      .then(() => {
        if (cancelled) return;
        scriptState.current = "loaded";
        if (!box.current || !window.turnstile || widgetId.current) return;
        widgetId.current = window.turnstile.render(box.current, {
          sitekey: siteKey,
          theme,
          // Fixed size: "flexible" renders at 0 width in some browsers
          // when its container has no definite width at render time.
          size: "normal",
          callback: (token: string) => {
            setFailed(false);
            onToken(token);
          },
          "expired-callback": () => onToken(""),
          "error-callback": () => {
            // A failed challenge leaves a dead widget; reset it so the
            // checkbox comes back for a fresh try instead of staying stuck.
            onToken("");
            try {
              if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
            } catch {
              /* widget already gone */
            }
          },
        });
      })
      .catch(() => {
        scriptState.current = "failed";
        if (!cancelled) {
          setFailed(true);
          onToken("");
          onWidgetUnavailable?.();
        }
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (widgetId.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch {
          /* widget already gone */
        }
        widgetId.current = null;
      }
    };
    // onToken is a stable setter in the caller; re-rendering must not re-mount
    // the widget or Turnstile issues a fresh challenge on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteKey, theme, attempt]);

  // Config still loading: say so instead of rendering nothing — a blank gap
  // with dead buttons reads as "login is fully broken".
  if (siteKey === null) {
    return (
      <div className="mt-3">
        <p className="text-center text-[11px] text-muted-foreground">
          Loading security check…
        </p>
      </div>
    );
  }

  // No key configured: nothing to render, the server accepts the request.
  if (!siteKey) return null;

  return (
    <div className="mt-3">
      <div ref={box} className="relative z-10 flex min-h-[65px] w-full justify-center" />
      {failed ? (
        <div className="mt-1 text-center">
          <p className="text-[11px] text-amber-300">
            Security check couldn&apos;t load in this browser.
          </p>
          <button
            type="button"
            onClick={() => setAttempt((a) => a + 1)}
            className="mt-1 text-[11px] font-semibold text-foreground underline underline-offset-4"
          >
            Try the security check again
          </button>
          {onWidgetUnavailable ? (
            <p className="mt-1 text-[11px] text-muted-foreground">
              You can still continue below — Google, GitHub, or email with a
              verification code.
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-1 text-center text-[11px] text-muted-foreground">
          Protected by Cloudflare. One quick check, then you are in.
        </p>
      )}
    </div>
  );
}
