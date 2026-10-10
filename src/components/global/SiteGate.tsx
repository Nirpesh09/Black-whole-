import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getSiteGateConfig, verifySiteVisitor, grantLimitedAccess } from "@/lib/site-gate.functions";
import { WarpLogo } from "@/components/WarpLogo";
import { AlertTriangle, ArrowRight, Loader2, RotateCcw } from "lucide-react";

const KEY = "bh.site-gate.v1";
const UNVERIFIED_KEY = "bh.site-gate.unverified.v1";
const TTL = 12 * 60 * 60 * 1000;
const BOT = /bot|crawl|spider|slurp|lighthouse|facebookexternalhit|preview/i;
const MAX_ATTEMPTS = 3;
const WIDGET_TIMEOUT_MS = 15000;

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: { sitekey: string; callback: (t: string) => void; theme?: string }) => string;
      reset: (id?: string) => void;
    };
  }
}

type State = "checking" | "challenge" | "blocked" | "open";

function initialGateState(): State {
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") return "checking";
    if (BOT.test(navigator.userAgent)) return "open";
    const passed = Number(localStorage.getItem(KEY) ?? 0);
    if (passed && Date.now() - passed < TTL) return "open";
    const limited = Number(localStorage.getItem(UNVERIFIED_KEY) ?? 0);
    if (limited && Date.now() - limited < TTL) return "open";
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
  const box = useRef<HTMLDivElement>(null);
  const attempts = useRef(0);
  const settled = useRef(false);
  const timers = useRef<number[]>([]);
  const cfg = useServerFn(getSiteGateConfig);
  const verify = useServerFn(verifySiteVisitor);
  const grantLimited = useServerFn(grantLimitedAccess);

  useEffect(() => {
    // Already verified via the synchronous initial-state check — nothing to do.
    // (state is captured from the first render; the gate only re-runs the
    // check when it wasn't already open.)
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
    // A previous "continue with limited access" choice is honoured for the TTL.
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
      setState("checking");
      const r = await verify({ data: { token } }).catch(() => ({
        ok: false as const,
        reason: "challenge" as const,
        message: "Could not verify right now. Reload to try again.",
      }));
      if (r.ok) {
        localStorage.setItem(KEY, String(Date.now()));
        setState("open");
      } else {
        setMessage(r.message);
        setState("blocked");
      }
    };

    const fail = (code: string) => {
      if (settled.current) return;
      attempts.current += 1;
      if (attempts.current < MAX_ATTEMPTS) {
        // Auto-retry with backoff (1.5s, 3s) instead of hard-blocking immediately.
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
      setMessage(
        code === "110200"
          ? "Cloudflare check isn't allowed on this address yet (domain not added to the Turnstile widget)."
          : "The Cloudflare check couldn't load. You can retry, or continue with limited access.",
      );
      setState("blocked");
    };

    const mount = () => {
      if (settled.current || !box.current || !window.turnstile) return;
      settled.current = false;
      try {
        window.turnstile.render(box.current, {
          sitekey: siteKeyRef.current,
          theme: "light",
          callback: submit,
          "error-callback": (code: string) => fail(String(code)),
          "expired-callback": () => window.turnstile?.reset(),
        } as never);
      } catch {
        fail("render");
      }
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

    // Start loading the Turnstile script immediately, in parallel with config.
    // Also used by the retry path to reload the script if it failed.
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
        if (!siteKey) return submit(""); // network check only until keys are added
        siteKeyRef.current = siteKey;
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
                  This page is displayed while the website verifies you are not a bot.
                </>
              )}
            </p>

            {state !== "blocked" && (
              <div className="mt-8">
                {state === "checking" && !retrying && (
                  <div className="flex items-center gap-3" aria-hidden>
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-gray-200 border-t-gray-700" />
                    <span className="text-sm text-gray-500">Verifying…</span>
                  </div>
                )}
                {retrying && <p className="text-sm text-gray-500">{sub}</p>}

                {/* Turnstile widget */}
                <div className={state === "checking" && !retrying ? "mt-4" : ""}>
                  <div ref={box} className="flex min-h-[65px] min-w-[300px] items-center" />
                </div>
              </div>
            )}

            {/* Blocked state */}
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
