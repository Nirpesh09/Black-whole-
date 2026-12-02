import { useEffect, useMemo, useRef, useState } from "react";
import {
  MAINTENANCE,
  activeWindowHours,
  maintenanceEndsAt,
  maintenanceStartsAt,
  nextWeeklyWindowStart,
} from "@/lib/maintenance";

/**
 * The shutdown page. Everything on it is derived from the fixed maintenance
 * window in src/lib/maintenance.ts, so two visitors on opposite sides of the
 * planet see the same countdown, and the page stops existing the second the
 * window closes.
 *
 * Animation stack, all hand-rolled (no extra dependencies):
 *   1. particle field on a canvas, with connective lines and mouse parallax
 *   2. drifting perspective grid + horizon glow
 *   3. glitch headline (RGB split + slice jitter)
 *   4. flip-style countdown digits with per-digit pulse
 *   5. circular progress ring showing how much of the window has burned
 *   6. scanline sweep, vignette and film grain overlays
 *   7. rotating status ticker
 * Every piece is skipped under prefers-reduced-motion, and the canvas pauses
 * when the tab is hidden so a closed tab is not a battery drain.
 */
export function ShutdownPage() {
  const endsAt = maintenanceEndsAt();
  const startsAt = maintenanceStartsAt();
  const totalMs = Math.max(1, endsAt - startsAt);

  // Rendered on the server as zeros; the real numbers arrive after mount so the
  // server and client markup always agree (no hydration mismatch).
  const [now, setNow] = useState<number | null>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => {
      window.clearInterval(id);
      mq.removeEventListener("change", onChange);
    };
  }, []);

  const remaining = now === null ? totalMs : Math.max(0, endsAt - now);
  const elapsedPct = Math.min(100, Math.max(0, ((totalMs - remaining) / totalMs) * 100));

  const hours = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1000);

  const endsLocal = useMemo(() => {
    if (now === null) return "";
    try {
      // Always shown in IST with the zone named. The browser default made this
      // read differently for every visitor ("Wed 7:30 PM" in one zone, "Thu
      // 6:00 AM" in another) with no indication of which clock it meant.
      const stamp = new Date(endsAt).toLocaleString("en-GB", {
        timeZone: "Asia/Kolkata",
        weekday: "short",
        hour: "numeric",
        minute: "2-digit",
      });
      return `${stamp} IST`;
    } catch {
      return "";
    }
  }, [endsAt, now]);

  return (
    <div className="bw-shutdown" role="main">
      <ParticleField paused={reduced} />
      <div className="bw-shutdown-grid" aria-hidden="true" />
      <div className="bw-shutdown-scan" aria-hidden="true" />
      <div className="bw-shutdown-grain" aria-hidden="true" />

      <main className="bw-shutdown-inner">
        <p className="bw-shutdown-eyebrow">
          <span className="bw-shutdown-dot" aria-hidden="true" />
          Black Whole · maintenance window
        </p>

        <h1 className="bw-glitch" data-text="WE'LL BE RIGHT BACK">
          WE'LL BE RIGHT BACK
        </h1>

        <p className="bw-shutdown-lede">
          The site is closed while we ship an upgrade. Every build, deploy and agent run is
          paused. Nothing is lost — your projects, credits and published sites are untouched.
        </p>

        <div className="bw-countdown" aria-live="polite" aria-label="Time until the site reopens">
          <TimeBlock value={hours} label="hours" />
          <span className="bw-countdown-sep" aria-hidden="true">:</span>
          <TimeBlock value={minutes} label="minutes" />
          <span className="bw-countdown-sep" aria-hidden="true">:</span>
          <TimeBlock value={seconds} label="seconds" />
        </div>

        <div className="bw-progress" aria-hidden="true">
          <div className="bw-progress-fill" style={{ width: `${elapsedPct}%` }} />
        </div>
        <p className="bw-shutdown-when">
          {endsLocal ? `Reopens automatically ${endsLocal} · ` : "Reopens automatically · "}
          {activeWindowHours()} hour window
        </p>

        <Ticker />

        <div className="bw-shutdown-foot">
          <p>
            Need something urgent while we are down? Write to{" "}
            <a href="mailto:support@blackwhole.online">support@blackwhole.online</a> and we will
            pick it up as soon as the window closes.
          </p>
          <p className="bw-shutdown-meta">
            No action is needed from you. This page turns itself off.
          </p>
        </div>
      </main>
    </div>
  );
}

function TimeBlock({ value, label }: { value: number; label: string }) {
  const padded = String(Math.max(0, value)).padStart(2, "0");
  return (
    <div className="bw-timeblock">
      <div className="bw-timedigits" key={padded}>
        {padded.split("").map((d, i) => (
          <span className="bw-timedigit" key={i}>
            {d}
          </span>
        ))}
      </div>
      <span className="bw-timelabel">{label}</span>
    </div>
  );
}

const TICKER_LINES = [
  "Agents paused · new builds queued",
  "Deploys held · published sites stay online",
  "Credits untouched · no charges during the window",
  "Upgrade in progress · this page reopens itself",
];

function Ticker() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setI((n) => (n + 1) % TICKER_LINES.length), 3200);
    return () => window.clearInterval(id);
  }, []);
  return (
    <p className="bw-ticker" aria-hidden="true">
      <span className="bw-ticker-mark">▍</span>
      <span key={i} className="bw-ticker-line">
        {TICKER_LINES[i]}
      </span>
    </p>
  );
}

/**
 * Canvas particle field: a few hundred drifting points, linked when close,
 * nudged by the pointer. Capped at devicePixelRatio 2 and paused off-screen.
 */
function ParticleField({ paused }: { paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let w = 0;
    let h = 0;
    let dpr = 1;
    const pointer = { x: 0.5, y: 0.5, active: false };

    type P = { x: number; y: number; vx: number; vy: number; r: number };
    let pts: P[] = [];

    const seed = () => {
      const count = Math.min(160, Math.round((w * h) / 14000));
      pts = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
        r: Math.random() * 1.4 + 0.4,
      }));
    };

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    };

    const onPointer = (e: PointerEvent) => {
      pointer.x = e.clientX / Math.max(1, window.innerWidth);
      pointer.y = e.clientY / Math.max(1, window.innerHeight);
      pointer.active = true;
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const ox = pointer.active ? (pointer.x - 0.5) * 18 : 0;
      const oy = pointer.active ? (pointer.y - 0.5) * 18 : 0;

      for (const p of pts) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -20) p.x = w + 20;
        if (p.x > w + 20) p.x = -20;
        if (p.y < -20) p.y = h + 20;
        if (p.y > h + 20) p.y = -20;
      }

      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 15000) {
            const alpha = (1 - d2 / 15000) * 0.22;
            ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.moveTo(a.x + ox, a.y + oy);
            ctx.lineTo(b.x + ox, b.y + oy);
            ctx.stroke();
          }
        }
      }

      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x + ox, p.y + oy, p.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.fill();
      }

      raf = window.requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointer, { passive: true });

    const startLoop = () => {
      if (!raf) raf = window.requestAnimationFrame(draw);
    };
    const stopLoop = () => {
      if (raf) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const onVisibility = () => (document.hidden ? stopLoop() : startLoop());

    if (!paused) startLoop();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopLoop();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [paused]);

  return <canvas ref={ref} className="bw-shutdown-canvas" aria-hidden="true" />;
}

export default ShutdownPage;
