import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getSiteGateConfig, verifySiteVisitor, grantLimitedAccess } from "@/lib/site-gate.functions";
import { WarpLogo } from "@/components/WarpLogo";
import { AlertTriangle, ArrowRight, Loader2, RotateCcw, ShieldCheck } from "lucide-react";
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

// Boot-log lines, one per gate stage (secure uplink -> observer scan -> horizon approach).
const LOG = ["secure uplink", "observer scan", "horizon approach"];

/**
 * Canvas event horizon: a tilted accretion disk of particles spiralling into a
 * pure-black core with a hot photon ring, over a slowly twinkling starfield.
 * Client-only (runs inside useEffect, so Math.random is SSR-safe here).
 * Turns amber-red when `danger` (blocked state).
 */
function EventHorizon({ danger }: { danger: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dangerRef = useRef(danger);
  dangerRef.current = danger;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let w = 0;
    let h = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#040408";
      ctx.fillRect(0, 0, w, h);
    };
    resize();
    window.addEventListener("resize", resize);

    const TILT = 0.52; // disk squash: accretion disk seen at an angle
    const horizon = () => Math.min(w, h) * 0.155;

    type P = { a: number; r: number; v: number; s: number; o: number };
    const make = (): P => ({
      a: Math.random() * Math.PI * 2,
      r: horizon() * (1.3 + Math.random() * 2),
      v: 0.55 + Math.random() * 0.9,
      s: 0.5 + Math.random() * 1.3,
      o: 0.3 + Math.random() * 0.6,
    });
    const parts: P[] = Array.from({ length: 300 }, make);

    const STARS = Array.from({ length: 60 }, () => ({
      x: Math.random(),
      y: Math.random(),
      s: 0.5 + Math.random() * 1.1,
      v: 0.5 + Math.random() * 1.5,
    }));

    const draw = (t: number) => {
      const cx = w / 2;
      const cy = h / 2;
      const hr = horizon();
      const hot = dangerRef.current;

      // Motion-trail fade.
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(4,4,8,0.35)";
      ctx.fillRect(0, 0, w, h);

      // Starfield.
      ctx.globalCompositeOperation = "lighter";
      for (const st of STARS) {
        ctx.fillStyle = `rgba(255,255,255,${0.1 + 0.16 * (0.5 + 0.5 * Math.sin(t * 0.001 * st.v))})`;
        ctx.fillRect(st.x * w, st.y * h, st.s, st.s);
      }

      // Accretion disk: Keplerian orbits, faster and hotter near the core.
      for (const p of parts) {
        const px = cx + Math.cos(p.a) * p.r;
        const py = cy + Math.sin(p.a) * p.r * TILT;
        const omega = (0.9 * p.v) / Math.pow(p.r / hr, 1.5);
        p.a += 0.016 * omega;
        p.r -= 0.05 + hr * 0.0022 * p.v;
        if (p.r <= hr * 1.02) {
          Object.assign(p, make());
          continue;
        }
        const x = cx + Math.cos(p.a) * p.r;
        const y = cy + Math.sin(p.a) * p.r * TILT;
        const heat = Math.max(0, 1 - (p.r - hr) / (hr * 2.4));
        const alpha = p.o * (0.2 + heat * 0.8);
        ctx.strokeStyle = hot
          ? `rgba(251,146,60,${alpha})`
          : heat > 0.6
            ? `rgba(244,240,255,${alpha})`
            : heat > 0.3
              ? `rgba(232,121,249,${alpha})`
              : `rgba(139,92,246,${alpha})`;
        ctx.lineWidth = p.s;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        ctx.stroke();
      }

      // Photon ring.
      ctx.globalCompositeOperation = "lighter";
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = hot ? "rgba(251,146,60,0.5)" : "rgba(232,121,249,0.45)";
      ctx.shadowColor = hot ? "rgba(251,146,60,0.8)" : "rgba(232,121,249,0.8)";
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(cx, cy, hr * 1.06, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Pure-black core, drawn last so it occludes any particle crossing it.
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.arc(cx, cy, hr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const t0 = performance.now();
    const frame = () => {
      draw(performance.now() - t0);
      raf = requestAnimationFrame(frame);
    };
    if (reduced) {
      draw(0);
    } else {
      raf = requestAnimationFrame(frame);
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div className="relative mx-auto h-56 w-72 sm:h-64 sm:w-80" aria-hidden>
      <canvas ref={ref} className="h-full w-full" />
    </div>
  );
}

function LogLine({ index, stage }: { index: number; stage: number }) {
  const done = index < stage;
  const active = index === stage;
  return (
    <div className="flex items-center gap-2.5 font-mono text-[11px] tracking-wide">
      <span
        className={cn(
          "grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border text-[9px] transition-colors duration-500",
          done && "border-emerald-400/50 bg-emerald-400/10 text-emerald-300",
          active && "border-fuchsia-400/50 bg-fuchsia-400/10 text-fuchsia-300",
          !done && !active && "border-white/10 text-white/25",
        )}
      >
        {done ? "✓" : active ? "▮" : "·"}
      </span>
      <span className={cn("uppercase transition-colors duration-500", done ? "text-emerald-300/80" : active ? "text-white/90" : "text-white/30")}>
        {LOG[index]}
      </span>
      {active && <span className="bh-blink ml-0.5 inline-block h-3 w-[7px] bg-fuchsia-300/80" />}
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
    state === "blocked" ? "Verification didn't finish" : state === "challenge" ? "Confirm you're human" : "Verifying your connection";
  const sub =
    state === "blocked" || retrying
      ? message
      : state === "challenge"
        ? "Tap the check below to confirm you're human and enter Black Whole."
        : "Black Whole verifies every visitor to keep the site safe. This takes a moment.";

  return (
    <>
      {children}
      {state !== "open" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Security check"
          className="fixed inset-0 z-[9999] overflow-y-auto bg-[#040408]"
        >
          <style>{`@keyframes bh-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } } @keyframes bh-blink { 0%, 49% { opacity: 1; } 50%, 100% { opacity: 0; } }`}</style>

          {/* Ambient backdrop: violet bloom + vignette */}
          <div className="pointer-events-none fixed inset-0" aria-hidden>
            <div className="absolute left-1/2 top-16 h-[46vmax] w-[46vmax] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(139,92,246,0.16),transparent_65%)] blur-3xl" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(0,0,0,0.6)_100%)]" />
          </div>

          <div className="relative grid min-h-full place-items-center px-6 py-12">
            <div className="w-full max-w-md text-center">
              {/* Event-horizon hero */}
              <div style={{ animation: "bh-rise 0.7s cubic-bezier(0.22,1,0.36,1) both" }}>
                <EventHorizon danger={state === "blocked"} />
              </div>

              <div className="flex justify-center" style={{ animation: "bh-rise 0.7s cubic-bezier(0.22,1,0.36,1) 0.1s both" }}>
                <WarpLogo size={34} animated={false} />
              </div>

              <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl" style={{ animation: "bh-rise 0.7s cubic-bezier(0.22,1,0.36,1) 0.15s both" }}>
                {heading}
              </h1>
              <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground" style={{ animation: "bh-rise 0.7s cubic-bezier(0.22,1,0.36,1) 0.2s both" }}>
                {sub}
              </p>

              {/* Boot log */}
              {state !== "blocked" && (
                <div
                  className="mx-auto mt-7 w-full max-w-[300px] space-y-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 text-left backdrop-blur"
                  style={{ animation: "bh-rise 0.7s cubic-bezier(0.22,1,0.36,1) 0.25s both" }}
                >
                  {LOG.map((_, i) => (
                    <LogLine key={i} index={i} stage={stage} />
                  ))}
                </div>
              )}

              {/* Verification console (Turnstile) */}
              {state !== "blocked" && (
                <div className="mx-auto mt-5 w-full max-w-[340px]" style={{ animation: "bh-rise 0.7s cubic-bezier(0.22,1,0.36,1) 0.35s both" }}>
                  <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] shadow-[0_0_60px_rgba(139,92,246,0.10)] backdrop-blur-xl">
                    <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-2.5">
                      <span className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.14em] text-white/40">
                        <ShieldCheck className="h-3.5 w-3.5 text-cyan-300/70" />
                        Human verification
                      </span>
                      <span className="font-mono text-[10px] text-white/25">CF·01</span>
                    </div>
                    <div className="flex min-h-[92px] flex-col items-center justify-center gap-2 px-4 py-4">
                      <div ref={box} className="flex min-h-[65px] min-w-[200px] items-center justify-center" />
                      {state === "checking" && (
                        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/25">awaiting beacon…</p>
                      )}
                    </div>
                    <div className="flex items-center justify-center gap-1.5 border-t border-white/[0.07] px-4 py-2 text-[10px] text-white/30">
                      <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400/80" />
                      Protected by Cloudflare
                    </div>
                  </div>
                </div>
              )}

              {/* Blocked state */}
              {state === "blocked" && (
                <div className="mx-auto mt-8 w-full max-w-xs space-y-2.5" style={{ animation: "bh-rise 0.7s cubic-bezier(0.22,1,0.36,1) 0.2s both" }}>
                  <div className="mb-4 flex justify-center">
                    <span className="grid h-12 w-12 place-items-center rounded-full border border-amber-400/30 bg-amber-400/10">
                      <AlertTriangle className="h-5 w-5 text-amber-300" />
                    </span>
                  </div>
                  <button
                    onClick={() => location.reload()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-black transition-transform hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Try again
                  </button>
                  <button
                    onClick={continueLimited}
                    disabled={limitedBusy}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-medium text-white/70 backdrop-blur transition hover:border-white/30 hover:text-white disabled:opacity-50"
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
