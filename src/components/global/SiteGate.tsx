import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getSiteGateConfig, verifySiteVisitor, grantLimitedAccess } from "@/lib/site-gate.functions";
import { WarpLogo } from "@/components/WarpLogo";
import { AlertTriangle, ArrowRight, Loader2, RotateCcw, ShieldCheck } from "lucide-react";

const KEY = "bh.site-gate.v1";
const UNVERIFIED_KEY = "bh.site-gate.unverified.v1";
const TTL = 12 * 60 * 60 * 1000;
const BOT = /bot|crawl|spider|slurp|lighthouse|facebookexternalhit|preview/i;
const MAX_ATTEMPTS = 3;
const WIDGET_TIMEOUT_MS = 60000;
const MANUAL_PROMPT_MS = 8000;
const MOUNT_TIMEOUT_MS = 12000;
const VERIFY_TIMEOUT_MS = 15000;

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

type State = "checking" | "challenge" | "blocked" | "open";

function getVerifiedCookieTimestamp(): number {
  try {
    const match = document.cookie.match(/(?:^|;\s*)bh_verified=([^;]+)/);
    const raw = match?.[1];
    if (!raw) return 0;
    const ts = Number(raw.split(".")[0]);
    return Number.isFinite(ts) ? ts : 0;
  } catch {
    return 0;
  }
}

function initialGateState(): State {
  try {
    if (typeof window === "undefined") return "checking";
    if (BOT.test(navigator.userAgent)) return "open";
    // 1. Domain-wide signed cookie (works across www/apex, survives localStorage clears)
    const cookieTs = getVerifiedCookieTimestamp();
    if (cookieTs && Date.now() - cookieTs < TTL) return "open";
    // 2. localStorage fallback (fast path)
    if (typeof localStorage !== "undefined") {
      const passed = Number(localStorage.getItem(KEY) ?? 0);
      if (passed && Date.now() - passed < TTL) return "open";
      const limited = Number(localStorage.getItem(UNVERIFIED_KEY) ?? 0);
      if (limited && Date.now() - limited < TTL) return "open";
    }
  } catch {
    /* storage unavailable — fall through to checking */
  }
  return "checking";
}

export function SiteGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(initialGateState);
  const [message, setMessage] = useState("");
  const [retrying, setRetrying] = useState(false);
  const [limitedBusy, setLimitedBusy] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const attempts = useRef(0);
  const settled = useRef(false);
  const timers = useRef<number[]>([]);
  const widgetId = useRef<string | null>(null);
  const cfg = useServerFn(getSiteGateConfig);
  const verify = useServerFn(verifySiteVisitor);
  const grantLimited = useServerFn(grantLimitedAccess);

  useEffect(() => {
    if (state === "open") return;
    if (BOT.test(navigator.userAgent)) {
      setState("open");
      return;
    }
    const passed = Number(localStorage.getItem(KEY) ?? 0);
    if (passed && Date.now() - passed < TTL) {
      setState("open");
      return;
    }
    const limited = Number(localStorage.getItem(UNVERIFIED_KEY) ?? 0);
    if (limited && Date.now() - limited < TTL) {
      setState("open");
      return;
    }

    const later = (fn: () => void, ms: number) => {
      timers.current.push(window.setTimeout(fn, ms));
    };

    const submit = async (token: string) => {
      settled.current = true;
      setRetrying(false);
      setShowManual(false);
      setVerifying(false);
      setState("checking");

      try {
        // Client-side timeout: never hang forever on the server call
        const result = await Promise.race([
          verify({ data: { token } }),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error("verify-timeout")), VERIFY_TIMEOUT_MS)
          ),
        ]);
        if (result.ok) {
          try {
            localStorage.setItem(KEY, String(Date.now()));
          } catch { /* ignore */ }
          setState("open");
          return;
        }
        throw new Error(result.message || "verification failed");
      } catch (err) {
        fail(err instanceof Error ? err.message : "verify");
      }
    };

    const fail = (code: string) => {
      if (localStorage.getItem(KEY) && settled.current) return;
      attempts.current += 1;
      if (attempts.current < MAX_ATTEMPTS) {
        setRetrying(true);
        setMessage(
          `The security check is taking longer than usual — retrying (${attempts.current}/${MAX_ATTEMPTS - 1})…`,
        );
        later(() => {
          setRetrying(false);
          if (!window.turnstile) {
            preloadScript(() => mount());
          } else {
            mount();
          }
        }, attempts.current * 1500);
        return;
      }
      settled.current = true;
      setRetrying(false);
      setShowManual(false);
      setVerifying(false);
      const braveMsg =
        "Brave Shields is blocking the security check. Tap the Brave lion icon → turn Shields OFF for this site → reload.";
      const blockedMsg =
        "The security widget was blocked (ad-blocker or browser shields). Turn off blocking for this site and retry.";
      setMessage(
        code === "110200"
          ? "Cloudflare check isn't allowed on this address yet (domain not added to the Turnstile widget)."
          : code === "brave-shields"
            ? braveMsg
            : code === "widget-blocked"
              ? blockedMsg
              : code === "script-timeout" || code === "script"
              ? "The security script couldn't load (network or content blocker). Check your connection, disable blockers for this site, then retry."
              : code === "config-timeout" || code === "verify-timeout"
              ? "The verification server is taking too long. Check your connection and retry."
              : "The Cloudflare check couldn't load. You can retry, or continue with limited access.",
      );
      setState("blocked");
    };

    const mount = () => {
      if (settled.current || !box.current || !window.turnstile) return;
      settled.current = false;
      try {
        if (widgetId.current) {
          try { window.turnstile.remove(widgetId.current); } catch { /* ignore */ }
          widgetId.current = null;
        }
        widgetId.current = window.turnstile.render(box.current, {
          sitekey: siteKeyRef.current,
          theme: "light",
          appearance: "always",
          callback: submit,
          "error-callback": (code: string) => fail(String(code)),
          "expired-callback": () => window.turnstile?.reset(widgetId.current ?? undefined),
        });
      } catch {
        fail("render");
      }
      // Zombie-widget detection: if the Turnstile iframe renders empty/broken
      // (blocked by Brave Shields, ad-blocker, etc.), neither callback nor
      // error-callback fires — detect the dead iframe and fail fast.
      later(() => {
        if (settled.current || !box.current) return;
        const iframe = box.current.querySelector("iframe");
        const rect = iframe?.getBoundingClientRect();
        const isDead = !iframe || (rect && (rect.width < 10 || rect.height < 10));
        if (isDead) {
          const isBrave = /brave/i.test(navigator.userAgent) || (navigator as unknown as { brave?: unknown }).brave !== undefined;
          fail(isBrave ? "brave-shields" : "widget-blocked");
          return;
        }
        setShowManual(true);
      }, 5000);
      later(() => {
        if (!settled.current) fail("timeout");
      }, WIDGET_TIMEOUT_MS);
    };

    const siteKeyRef = { current: "" };
    let scriptReady = false;
    let configReady = false;

    const tryMount = () => {
      if (scriptReady && configReady && siteKeyRef.current) {
        setState("challenge");
        mount();
      }
    };

    // If script + config aren't both ready in time, don't hang on spinner forever
    later(() => {
      if (!settled.current && !scriptReady) {
        fail("script-timeout");
      } else if (!settled.current && !configReady) {
        // Config failed but script is ready — try server-only verification
        fail("config-timeout");
      }
    }, MOUNT_TIMEOUT_MS);

    const preloadScript = (onReady?: () => void) => {
      if (window.turnstile) {
        scriptReady = true;
        if (onReady) onReady();
        else tryMount();
        return;
      }
      (window as unknown as Record<string, unknown>).__bhTurnstileReady = () => {
        scriptReady = true;
        if (onReady) onReady();
        else tryMount();
      };
      document.querySelectorAll("script[data-bh-turnstile]").forEach((s) => s.remove());
      const s = document.createElement("script");
      s.dataset.bhTurnstile = "1";
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__bhTurnstileReady";
      s.async = true;
      s.onerror = () => fail("script");
      document.head.appendChild(s);
    };
    preloadScript();

    cfg()
      .then(({ siteKey }) => {
        if (settled.current) return;
        if (!siteKey) return submit("");
        siteKeyRef.current = siteKey;
        (window as unknown as { __bhSiteKey?: string }).__bhSiteKey = siteKey;
        configReady = true;
        tryMount();
      })
      .catch(() => submit(""));

    return () => {
      settled.current = true;
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const manualVerify = () => {
    setVerifying(true);
    setShowManual(false);
    settled.current = false;
    attempts.current = 0;
    try {
      if (window.turnstile && widgetId.current) {
        window.turnstile.execute(widgetId.current);
      } else if (box.current && window.turnstile) {
        // Re-render WITH callbacks — without them verification can never complete
        try { if (widgetId.current) window.turnstile.remove(widgetId.current); } catch { /* ignore */ }
        widgetId.current = window.turnstile.render(box.current, {
          sitekey: (window as unknown as { __bhSiteKey?: string }).__bhSiteKey ?? "",
          theme: "light",
          appearance: "always",
          callback: (token: string) => submit(token),
          "error-callback": (code: string) => fail(String(code)),
          "expired-callback": () => window.turnstile?.reset(widgetId.current ?? undefined),
        });
        if (widgetId.current) window.turnstile.execute(widgetId.current);
      }
    } catch {
      setVerifying(false);
      setShowManual(true);
    }
    window.setTimeout(() => {
      if (!settled.current) {
        setVerifying(false);
        setShowManual(true);
      }
    }, 15000);
  };

  const continueLimited = async () => {
    setLimitedBusy(true);
    try {
      await grantLimited();
      localStorage.setItem(UNVERIFIED_KEY, String(Date.now()));
      setState("open");
    } catch {
      setMessage("Could not enable limited access. Please try again.");
    } finally {
      setLimitedBusy(false);
    }
  };

  const sub =
    state === "blocked" || retrying
      ? message
      : state === "challenge"
        ? "Confirm you're human to continue."
        : "This only takes a second.";

  return (
    <>
      {children}
      {state !== "open" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Security check"
          className="fixed inset-0 z-[9999] overflow-y-auto bg-white"
        >
          <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col justify-center px-6 py-12 sm:px-10">
            <div className="flex items-center gap-3">
              <WarpLogo size={30} animated={false} />
              <span className="text-[26px] font-semibold tracking-tight text-gray-900">blackwhole.online</span>
            </div>

            <h1 className="mt-10 text-[26px] font-semibold tracking-tight text-gray-900">
              {state === "blocked" ? "Verification couldn't finish" : "Performing security verification"}
            </h1>
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-gray-600">
              {state === "blocked" || retrying ? (
                sub
              ) : (
                <>
                  This website uses a security service to protect against malicious bots.
                  Click the button below to verify you are human.
                </>
              )}
            </p>

            {state !== "blocked" && (
              <div className="mt-8">
                {state === "checking" && !retrying && !showManual && (
                  <div className="flex items-center gap-3" aria-hidden>
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-gray-200 border-t-gray-700" />
                    <span className="text-sm text-gray-500">Verifying…</span>
                  </div>
                )}
                {retrying && <p className="text-sm text-gray-500">{sub}</p>}

                <div className={state === "checking" && !retrying ? "mt-4" : ""}>
                  <div ref={box} className="flex min-h-[65px] min-w-[300px] items-center" />
                </div>

                {(showManual || state === "challenge") && (
                  <button
                    onClick={manualVerify}
                    disabled={verifying}
                    className="mt-6 flex w-full max-w-sm items-center justify-center gap-2 rounded-md bg-gray-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-gray-700 disabled:opacity-50"
                  >
                    {verifying ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Verifying…
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4" />
                        Verify you are human
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            {state === "blocked" && (
              <div className="mt-8 max-w-sm space-y-3">
                <div className="flex items-center gap-2 text-amber-600">
                  <AlertTriangle className="h-5 w-5" />
                  <span className="text-sm font-medium">Check didn't finish</span>
                </div>
                <button
                  onClick={() => location.reload()}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-gray-700"
                >
                  <RotateCcw className="h-4 w-4" />
                  Try again
                </button>
                <button
                  onClick={continueLimited}
                  disabled={limitedBusy}
                  className="flex w-full items-center justify-center gap-2 rounded-md border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:border-gray-400 hover:text-gray-900 disabled:opacity-50"
                >
                  {limitedBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                  {limitedBusy ? "Enabling…" : "Continue with limited access"}
                </button>
                <p className="text-xs leading-relaxed text-gray-500">
                  Limited access lets you browse, but AI features stay locked until the security check passes.
                </p>
              </div>
            )}
          </div>

          <p className="absolute inset-x-0 bottom-5 text-center text-xs text-gray-400">
            Performance and Security by Cloudflare
          </p>
        </div>
      )}
    </>
  );
}
