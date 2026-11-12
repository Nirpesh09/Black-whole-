// Cloudflare Turnstile for the sign-in / sign-up form.
//
// The site-wide gate already runs an invisible challenge, but a login form needs
// its own token: the server checks it with the same TURNSTILE_SECRET_KEY before
// it will look at a password. One component, one job: render the widget, hand
// the token up, and stay invisible when Turnstile is not configured so the form
// never blocks on a missing key.
//
// A failed load must never fail silently: if Cloudflare's script is blocked
// (a browser's tracking protection, an ad-blocker) or the widget never
// appears, the box says so and offers a retry — an empty box with dead
// buttons is the "login is fully broken" report.

import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getSiteGateConfig } from "@/lib/site-gate.functions";

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: Record<string, unknown>,
      ) => string;
      reset: (id?: string) => void;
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
  onToken,
  theme = "dark",
}: {
  onToken: (token: string) => void;
  theme?: "dark" | "light" | "auto";
}) {
  const cfg = useServerFn(getSiteGateConfig);
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const [siteKey, setSiteKey] = useState<string | null>(null);
  // True when the widget could not be shown: script blocked, or the
  // iframe never appeared. Shows a retry instead of an empty box.
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    cfg()
      .then((c) => {
        if (!cancelled) setSiteKey(c.siteKey || "");
      })
      .catch(() => {
        if (!cancelled) setSiteKey("");
      });
    return () => {
      cancelled = true;
    };
  }, [cfg]);

  useEffect(() => {
    if (!siteKey || !box.current) return;
    let cancelled = false;
    setFailed(false);
    // Watchdog: if Turnstile's iframe never appears in the box, say so
    // instead of leaving an empty box and dead sign-in buttons.
    const watchdog = window.setTimeout(() => {
      if (!cancelled && !box.current?.querySelector("iframe")) {
        setFailed(true);
        onToken("");
      }
    }, 8000);
    loadTurnstile()
      .then(() => {
        if (cancelled || !box.current || !window.turnstile || widgetId.current) return;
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
        if (!cancelled) setFailed(true);
        onToken("");
      });
    return () => {
      cancelled = true;
      window.clearTimeout(watchdog);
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
        </div>
      ) : (
        <p className="mt-1 text-center text-[11px] text-muted-foreground">
          Protected by Cloudflare. One quick check, then you are in.
        </p>
      )}
    </div>
  );
}
