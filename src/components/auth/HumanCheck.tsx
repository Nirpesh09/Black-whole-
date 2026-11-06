// Cloudflare Turnstile for the sign-in / sign-up form.
//
// The site-wide gate already runs an invisible challenge, but a login form needs
// its own token: the server checks it with the same TURNSTILE_SECRET_KEY before
// it will look at a password. One component, one job: render the widget, hand
// the token up, and stay invisible when Turnstile is not configured so the form
// never blocks on a missing key.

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
    s.onerror = () => reject(new Error("turnstile failed to load"));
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
    loadTurnstile()
      .then(() => {
        if (cancelled || !box.current || !window.turnstile || widgetId.current) return;
        widgetId.current = window.turnstile.render(box.current, {
          sitekey: siteKey,
          theme,
          size: "flexible",
          callback: (token: string) => onToken(token),
          "expired-callback": () => onToken(""),
          "error-callback": () => onToken(""),
        });
      })
      .catch(() => onToken(""));
    return () => {
      cancelled = true;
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
  }, [siteKey, theme]);

  // No key configured: nothing to render, the server accepts the request.
  if (!siteKey) return null;

  return (
    <div className="mt-3">
      <div ref={box} className="flex justify-center" />
      <p className="mt-1 text-center text-[11px] text-muted-foreground">
        Protected by Cloudflare. One quick check, then you are in.
      </p>
    </div>
  );
}
