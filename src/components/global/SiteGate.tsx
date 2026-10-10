import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getSiteGateConfig, verifySiteVisitor, grantLimitedAccess } from "@/lib/site-gate.functions";
import { WarpLogo } from "@/components/WarpLogo";
import { AlertTriangle, ArrowRight, Check, Loader2, RotateCcw, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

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

const STEPS = ["Secure connection", "Human check", "Enter"];

// Deterministic floating particles for the animated background (no Math.random — SSR safe).
const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 53 + 11) % 100}%`,
  top: `${(i * 41 + 23) % 100}%`,
  size: 2 + (i % 3),
  delay: `${-((i * 5) % 10)}s`,
  duration: `${5 + (i % 4) * 2}s`,
  opacity: 0.25 + ((i * 13) % 40) / 100,
}));

function StepDot({ index, stage }: { index: number; stage: number }) {
  const done = index < stage;
  const active = index === stage;
  return (
    <div className="flex flex-col items-center gap-1.5">
      <span
        className={cn(
          "grid h-8 w-8 place-items-center rounded-full border text-xs font-semibold transition-all duration-500",
          done && "border-emerald-400/60 bg-emerald-400/15 text-emerald-300",
          active && "border-fuchsia-400/70 bg-fuchsia-400/15 text-fuchsia-200 shadow-[0_0_18px_rgba(232,121,249,0.35)]",
          !done && !active && "border-white/10 bg-white/5 text-white/30",
        )}
      >
        {done ? <Check className="h-4 w-4" /> : active ? <Loader2 className="h-4 w-4 animate-spin" /> : index + 1}
      </span>
      <span className={cn("text-[11px] font-medium", active ? "text-foreground" : done ? "text-emerald-300/80" : "text-white/30")}>
        {STEPS[index]}
      </span>
    </div>
  );
}

export function SiteGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>("checking");
  const [stage, setStage] = useState(0);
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
      setStage(2);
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
        setStage(1);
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
    state === "blocked" ? "Check didn't finish" : state === "challenge" ? "One quick check" : "Checking your connection";
  const sub =
    state === "blocked" || retrying
      ? message
      : state === "challenge"
        ? "Confirm you're human to enter Black Whole."
        : "Black Whole verifies every visitor to keep the site safe. This takes a moment.";

  return (
    <>
      {children}
      {state !== "open" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Security check"
          className="fixed inset-0 z-[9999] overflow-y-auto bg-[#05070a]"
        >
          <style>{`@keyframes gate-progress { from { transform: translateX(-110%); } to { transform: translateX(320%); } }`}</style>

          {/* Animated background: aurora + floating particles */}
          <div className="pointer-events-none fixed inset-0" aria-hidden>
            <div className="at-bg-aurora absolute -left-32 top-[-10%] h-[55vmax] w-[55vmax] rounded-full bg-[radial-gradient(circle,rgba(124,58,237,0.36),transparent_65%)] blur-3xl" />
            <div className="at-bg-aurora absolute bottom-[-15%] right-[-10%] h-[50vmax] w-[50vmax] rounded-full bg-[radial-gradient(circle,rgba(217,70,239,0.28),transparent_65%)] blur-3xl" style={{ animationDelay: "-5s" }} />
            <div className="absolute left-1/2 top-1/3 h-[40vmax] w-[40vmax] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(14,165,233,0.18),transparent_65%)] blur-3xl" />
            {PARTICLES.map((p, i) => (
              <span
                key={i}
                className="at-float-y absolute rounded-full bg-white"
                style={{ left: p.left, top: p.top, width: p.size, height: p.size, opacity: p.opacity, animationDelay: p.delay, animationDuration: p.duration }}
              />
            ))}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.55)_100%)]" />
          </div>

          <div className="relative grid min-h-full place-items-center px-6 py-14">
            <div className="w-full max-w-md text-center">
              {/* Ring logo with orbiting light ring — no backdrop disc */}
              <div className="at-fade-up relative mx-auto h-36 w-36">
                <div
                  className="at-pulse-soft absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(232,121,249,0.22),transparent_70%)] blur-2xl"
                  aria-hidden
                />
                <div
                  className="at-spin-slow absolute inset-0 rounded-full"
                  aria-hidden
                  style={{
                    padding: 3,
                    background:
                      "conic-gradient(from 0deg, transparent 0%, #e879f9 12%, transparent 26%, transparent 54%, #22d3ee 68%, transparent 82%)",
                    WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
                    WebkitMaskComposite: "xor",
                    maskComposite: "exclude",
                  }}
                />
                <div className="absolute inset-0 grid place-items-center">
                  <WarpLogo size={64} animated={false} />
                </div>
              </div>

              <h1 className="at-fade-up mt-8 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl" style={{ animationDelay: "0.1s" }}>
                {heading}
              </h1>
              <p className="at-fade-up mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground" style={{ animationDelay: "0.2s" }}>
                {sub}
              </p>

              {/* Step indicator */}
              {state !== "blocked" && (
                <div key={stage} className="at-fade-up mt-8 flex items-start justify-center gap-6 sm:gap-8" style={{ animationDelay: "0.25s" }}>
                  <StepDot index={0} stage={stage} />
                  <div className={cn("mt-4 h-px w-10 sm:w-14 transition-colors duration-500", stage > 0 ? "bg-emerald-400/50" : "bg-white/10")} />
                  <StepDot index={1} stage={stage} />
                  <div className={cn("mt-4 h-px w-10 sm:w-14 transition-colors duration-500", stage > 1 ? "bg-emerald-400/50" : "bg-white/10")} />
                  <StepDot index={2} stage={stage} />
                </div>
              )}

              {/* Indeterminate shimmer progress */}
              {state !== "blocked" && (
                <div className="mx-auto mt-8 h-1 w-56 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full w-1/3 rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-400 to-cyan-400"
                    style={{ animation: "gate-progress 1.6s cubic-bezier(0.65, 0, 0.35, 1) infinite" }}
                  />
                </div>
              )}

              {/* Turnstile widget in a glass pill */}
              {state !== "blocked" && (
                <div className="at-fade-up mx-auto mt-8 w-fit" style={{ animationDelay: "0.3s" }}>
                  <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-3 shadow-[0_0_40px_rgba(232,121,249,0.08)] backdrop-blur-xl">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-fuchsia-300/80" />
                    <div ref={box} className="flex min-h-[65px] min-w-[200px] items-center justify-center" />
                  </div>
                  <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-white/35">
                    <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    Protected by Cloudflare
                  </p>
                </div>
              )}

              {/* Blocked state */}
              {state === "blocked" && (
                <div className="at-fade-up mx-auto mt-8 w-full max-w-xs space-y-2.5" style={{ animationDelay: "0.2s" }}>
                  <div className="mb-4 flex justify-center">
                    <span className="grid h-12 w-12 place-items-center rounded-full border border-amber-400/30 bg-amber-400/10">
                      <AlertTriangle className="h-5 w-5 text-amber-300" />
                    </span>
                  </div>
                  <button
                    onClick={() => location.reload()}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_30px_rgba(217,70,239,0.35)] transition-transform hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Try again
                  </button>
                  <button
                    onClick={continueLimited}
                    disabled={limitedBusy}
                    className="flex w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-medium text-white/70 backdrop-blur transition hover:border-white/30 hover:text-white disabled:opacity-50"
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
        </div>
      )}
    </>
  );
}
