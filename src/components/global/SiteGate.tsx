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

export function SiteGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>("checking");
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
          mount();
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
      if (settled.current || !box.current) return;
      settled.current = false;
      const run = () => {
        if (settled.current || !box.current || !window.turnstile) return;
        try {
          window.turnstile.render(box.current, {
            sitekey: siteKeyRef.current,
            theme: "auto",
            callback: submit,
            "error-callback": (code: string) => fail(String(code)),
            "expired-callback": () => window.turnstile?.reset(),
          } as never);
        } catch {
          fail("render");
        }
      };
      (window as unknown as Record<string, unknown>).__bhTurnstileReady = run;
      if (window.turnstile) {
        run();
        return;
      }
      // Drop a previously failed script tag so the retry fetches it fresh.
      document.querySelectorAll("script[data-bh-turnstile]").forEach((s) => s.remove());
      const s = document.createElement("script");
      s.dataset.bhTurnstile = "1";
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__bhTurnstileReady";
      s.async = true;
      s.onerror = () => fail("script");
      document.head.appendChild(s);
      later(() => {
        if (!settled.current) fail("timeout");
      }, WIDGET_TIMEOUT_MS);
    };

    const siteKeyRef = { current: "" };
    cfg()
      .then(({ siteKey }) => {
        if (settled.current) return;
        if (!siteKey) return submit(""); // network check only until keys are added
        siteKeyRef.current = siteKey;
        setState("challenge");
        mount();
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

  const heading =
    state === "blocked" ? "Check didn't finish" : state === "challenge" ? "Quick security check" : "Checking your connection";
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
          className="fixed inset-0 z-[9999] overflow-y-auto bg-[#0e1525]"
        >
          <div className="relative grid min-h-full place-items-center px-6 py-12">
            <div className="w-full max-w-xs text-center">
              <div className="flex justify-center">
                <WarpLogo size={36} animated={false} />
              </div>

              <h1 className="mt-6 text-lg font-semibold tracking-tight text-white">{heading}</h1>
              <p className="mt-1.5 text-sm leading-relaxed text-white/60">{sub}</p>

              {state !== "blocked" && (
                <>
                  {state === "checking" && (
                    <div className="mt-6 flex justify-center" aria-hidden>
                      <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/15 border-t-white/80" />
                    </div>
                  )}

                  {/* Turnstile widget */}
                  <div className="mt-6 flex justify-center">
                    <div ref={box} className="flex min-h-[65px] min-w-[200px] items-center justify-center" />
                  </div>
                </>
              )}

              {/* Blocked state */}
              {state === "blocked" && (
                <div className="mt-6 space-y-2">
                  <div className="flex justify-center pb-1">
                    <AlertTriangle className="h-5 w-5 text-amber-300/80" />
                  </div>
                  <button
                    onClick={() => location.reload()}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black transition hover:bg-white/90"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Try again
                  </button>
                  <button
                    onClick={continueLimited}
                    disabled={limitedBusy}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-white/70 transition hover:border-white/30 hover:text-white disabled:opacity-50"
                  >
                    {limitedBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                    {limitedBusy ? "Enabling…" : "Continue with limited access"}
                  </button>
                  <p className="pt-1 text-[11px] leading-relaxed text-white/40">
                    Limited access lets you browse, but AI features stay locked until the security check passes.
                  </p>
                </div>
              )}
            </div>
          </div>

          <p className="absolute inset-x-0 bottom-5 text-center text-[11px] text-white/30">
            Protected by Cloudflare
          </p>
        </div>
      )}
    </>
  );
}
