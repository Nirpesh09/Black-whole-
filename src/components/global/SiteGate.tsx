import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getSiteGateConfig, verifySiteVisitor, hasVerifiedSession } from "@/lib/site-gate.functions";
import { ShieldCheck, ShieldAlert } from "lucide-react";

const KEY = "bh.site-gate.v1";
const TTL = 12 * 60 * 60 * 1000;
const BOT = /bot|crawl|spider|slurp|lighthouse|facebookexternalhit|preview/i;

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      execute: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

type VerifyState = "unknown" | "verifying" | "verified" | "unverified";

function getCookieTimestamp(): number {
  try {
    const match = document.cookie.match(/(?:^|;\s*)bh_verified=([^;]+)/);
    const ts = Number(match?.[1]?.split(".")[0]);
    return Number.isFinite(ts) ? ts : 0;
  } catch {
    return 0;
  }
}

function isAlreadyVerified(): boolean {
  try {
    if (BOT.test(navigator.userAgent)) return true;
    const cookieTs = getCookieTimestamp();
    if (cookieTs && Date.now() - cookieTs < TTL) return true;
    const stored = Number(localStorage.getItem(KEY) ?? 0);
    if (stored && Date.now() - stored < TTL) return true;
  } catch {
    /* ignore */
  }
  return false;
}

/**
 * Non-blocking visitor verification.
 *
 * The site NEVER blocks on this. It renders children immediately and verifies
 * silently in the background using an invisible Turnstile widget. If
 * verification fails, a subtle badge appears — the user can still browse.
 * Sensitive API routes enforce verification server-side.
 */
export function SiteGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<VerifyState>(() =>
    typeof window !== "undefined" && isAlreadyVerified() ? "verified" : "unknown",
  );
  const [showBadge, setShowBadge] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const verify = useServerFn(verifySiteVisitor);
  const checkSession = useServerFn(hasVerifiedSession);
  const cfg = useServerFn(getSiteGateConfig);

  useEffect(() => {
    if (done.current) return;
    if (isAlreadyVerified()) {
      setState("verified");
      done.current = true;
      return;
    }

    setState("verifying");
    let cancelled = false;

    const markVerified = () => {
      if (cancelled || done.current) return;
      done.current = true;
      try {
        localStorage.setItem(KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
      setState("verified");
      setShowBadge(false);
    };

    const markUnverified = () => {
      if (cancelled || done.current) return;
      done.current = true;
      setState("unverified");
      // Show a subtle badge after a delay — never block
      window.setTimeout(() => {
        if (!cancelled) setShowBadge(true);
      }, 3000);
    };

    const runInvisible = async () => {
      try {
        // 1. Check server session first (cookie-based, no widget needed)
        const session = await Promise.race([
          checkSession(),
          new Promise<{ verified: boolean }>((_, reject) =>
            window.setTimeout(() => reject(new Error("timeout")), 8000),
          ),
        ]);
        if (session.verified) {
          markVerified();
          return;
        }

        // 2. Get Turnstile config
        const { siteKey } = await Promise.race([
          cfg(),
          new Promise<{ siteKey: string }>((_, reject) =>
            window.setTimeout(() => reject(new Error("timeout")), 8000),
          ),
        ]);
        if (!siteKey) {
          // No Turnstile configured — verify via server IP check only
          const result = await Promise.race([
            verify({ data: { token: "" } }),
            new Promise<never>((_, reject) =>
              window.setTimeout(() => reject(new Error("timeout")), 10000),
            ),
          ]);
          if (result.ok) markVerified();
          else markUnverified();
          return;
        }

        // 3. Load Turnstile script and render invisible widget
        await loadTurnstile();
        if (cancelled || !box.current || !window.turnstile) {
          markUnverified();
          return;
        }

        const widgetId = window.turnstile.render(box.current, {
          sitekey: siteKey,
          size: "normal",
          execution: "execute",
          appearance: "interaction-only",
          callback: async (token: string) => {
            try {
              const result = await Promise.race([
                verify({ data: { token } }),
                new Promise<never>((_, reject) =>
                  window.setTimeout(() => reject(new Error("timeout")), 12000),
                ),
              ]);
              if (result.ok) markVerified();
              else markUnverified();
            } catch {
              markUnverified();
            }
          },
          "error-callback": () => markUnverified(),
          "expired-callback": () => markUnverified(),
        });

        // Execute the invisible challenge
        window.turnstile.execute(widgetId);

        // Fallback: if no callback in 20s, don't block — mark unverified
        window.setTimeout(() => {
          if (!done.current) markUnverified();
        }, 20000);
      } catch {
        markUnverified();
      }
    };

    runInvisible();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {children}
      {/* Hidden container for invisible Turnstile widget */}
      <div ref={box} style={{ position: "absolute", width: 0, height: 0, overflow: "hidden", pointerEvents: "none" }} aria-hidden />
      {/* Subtle badge — only shown if verification failed, never blocks */}
      {showBadge && state === "unverified" && (
        <button
          onClick={() => {
            done.current = false;
            setShowBadge(false);
            setState("verifying");
            // Re-trigger verification by remounting effect
            window.location.reload();
          }}
          className="fixed bottom-4 left-4 z-[60] flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200 backdrop-blur-md transition-all hover:bg-amber-500/20 sm:bottom-5 sm:left-5 sm:text-sm"
          title="Complete security verification"
        >
          <ShieldAlert className="h-4 w-4" />
          <span>Verify to unlock AI features</span>
        </button>
      )}
    </>
  );
}

function loadTurnstile(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.turnstile) {
      resolve();
      return;
    }
    const timeout = window.setTimeout(() => reject(new Error("script-timeout")), 10000);
    (window as unknown as Record<string, unknown>).__bhTurnstileBg = () => {
      window.clearTimeout(timeout);
      resolve();
    };
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__bhTurnstileBg";
    s.async = true;
    s.onerror = () => {
      window.clearTimeout(timeout);
      reject(new Error("script-error"));
    };
    document.head.appendChild(s);
  });
}

/** Hook for components that need to know verification status. */
export function useVerificationStatus() {
  const [verified, setVerified] = useState(() =>
    typeof window !== "undefined" ? isAlreadyVerified() : false,
  );
  useEffect(() => {
    const check = () => setVerified(isAlreadyVerified());
    const interval = window.setInterval(check, 5000);
    return () => window.clearInterval(interval);
  }, []);
  return verified;
}
