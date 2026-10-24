import { useEffect, useRef } from "react";
import type { MotionValue } from "motion/react";
import type { DotState } from "@/components/voice/dot-state";

/* The Dot — a canvas-2D voice orb with a full, honest state vocabulary.
   It never touches the microphone or the network itself: the overlay feeds
   it a 0–1 activity level (real mic RMS while listening, word-boundary
   pulses while speaking) and a 0–1 tone value (high-frequency energy
   share), and the Dot draws from those plus its state. No animation runs
   on a timer alone — when there is no audio, the Dot breathes slowly or
   holds still, and it says so via its state label in the panel.
   Rendering is canvas 2D on purpose: it carries every state with no
   WebGL, stays cheap on phones, and pauses entirely when the tab hides. */

type DotProps = {
  activity: MotionValue<number>;
  tone?: MotionValue<number>;
  state: DotState;
  /** 0–1 fraction of live build steps finished (working state only). */
  progress?: number;
  className?: string;
  "aria-label"?: string;
};

const TINT: Record<DotState, [number, number, number]> = {
  starting: [255, 255, 255],
  listening: [52, 211, 153],
  thinking: [56, 189, 248],
  speaking: [255, 255, 255],
  working: [251, 191, 36],
  complete: [52, 211, 153],
  error: [248, 113, 113],
  reconnecting: [251, 191, 36],
  "needs-tap": [255, 255, 255],
  unsupported: [255, 255, 255],
};

function rgba(rgb: [number, number, number], a: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

export function Dot({
  activity,
  tone,
  state,
  progress = 0,
  className,
  "aria-label": ariaLabel,
}: DotProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<DotState>(state);
  const progressRef = useRef(progress);
  const reducedRef = useRef(false);
  stateRef.current = state;
  progressRef.current = progress;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mq =
      typeof window !== "undefined" && "matchMedia" in window
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    const syncReduced = () => {
      reducedRef.current = mq?.matches ?? false;
    };
    syncReduced();
    mq?.addEventListener("change", syncReduced);

    let raf = 0;
    let visible = true;
    let w = 0;
    let h = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = Math.max(1, Math.round(rect.width * dpr));
      h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    resize();
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(resize)
        : null;
    ro?.observe(canvas);

    const onVis = () => {
      visible = document.visibilityState !== "hidden";
      if (visible) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(raf);
      }
    };
    document.addEventListener("visibilitychange", onVis);

    const draw = (t: number) => {
      const cx = w / 2;
      const cy = h / 2;
      const base = Math.min(w, h);
      const s = stateRef.current;
      const tint = TINT[s];
      const reduced = reducedRef.current;
      const level = Math.max(0, Math.min(1, activity.get()));
      const toneV = Math.max(0, Math.min(1, tone?.get() ?? 0.5));
      const prog = Math.max(0, Math.min(1, progressRef.current));
      // Frozen time in reduced-motion mode: one steady composition.
      const tt = reduced ? 0 : t;
      const breathe = reduced ? 0 : Math.sin(tt / 1400);

      ctx.clearRect(0, 0, w, h);

      const coreR = base * 0.3;
      let coreScale = 1 + 0.04 * breathe;
      let ringAlpha = 0.35;
      let ringScale = 1;
      if (s === "listening") {
        coreScale = 1 + level * 0.22 + 0.03 * breathe;
        ringScale = 1 + level * 0.35;
        ringAlpha = 0.25 + level * 0.55;
      } else if (s === "speaking") {
        coreScale = 1 + level * 0.28;
        ringScale = 1 + level * 0.3;
        ringAlpha = 0.3 + level * 0.6;
      } else if (s === "thinking") {
        coreScale = 1 + 0.05 * Math.sin(tt / 500);
        ringAlpha = 0.4;
      } else if (s === "working") {
        coreScale = 1 + 0.06 * Math.sin(tt / 450);
        ringAlpha = 0.5;
      } else if (s === "reconnecting") {
        // Slow shrink-grow, deliberately slower than listening's pulse so
        // a dying connection never reads as "listening".
        const slow = Math.sin(tt / 900);
        coreScale = 1 + 0.14 * slow;
        ringScale = 1 + 0.18 * slow;
        ringAlpha = 0.45;
      } else if (s === "error" || s === "needs-tap" || s === "unsupported") {
        coreScale = 1;
        ringAlpha = s === "error" ? 0.6 : 0.22;
      } else if (s === "complete") {
        coreScale = 1.08;
        ringScale = 1.25;
        ringAlpha = 0.5;
      }

      // Outer glow — tone shifts it subtly toward white on sibilance.
      const glowR = coreR * coreScale * 1.9;
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
      glow.addColorStop(0, rgba(tint, 0.28 + toneV * 0.08));
      glow.addColorStop(0.6, rgba(tint, 0.1));
      glow.addColorStop(1, rgba(tint, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Core — bright centre, the way the blue orb reads at a glance.
      const core = ctx.createRadialGradient(
        cx - coreR * 0.25,
        cy - coreR * 0.3,
        0,
        cx,
        cy,
        coreR * coreScale,
      );
      core.addColorStop(0, "rgba(255,255,255,0.98)");
      core.addColorStop(0.55, rgba(tint, 0.85));
      core.addColorStop(1, rgba(tint, 0.35));
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * coreScale, 0, Math.PI * 2);
      ctx.fill();

      // Rings — the state vocabulary lives here.
      ctx.lineWidth = Math.max(1, base * 0.004);
      if (s === "thinking") {
        // Slow rotating dashed arc: unmistakably "working it out".
        ctx.strokeStyle = rgba(tint, ringAlpha);
        ctx.setLineDash([base * 0.05, base * 0.035]);
        ctx.lineDashOffset = reduced ? 0 : -tt / 22;
        ctx.beginPath();
        ctx.arc(cx, cy, coreR * 1.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (s === "working") {
        // Progress arc + orbiting dots: a long task never looks frozen.
        ctx.strokeStyle = rgba([255, 255, 255], 0.18);
        ctx.beginPath();
        ctx.arc(cx, cy, coreR * 1.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = rgba(tint, 0.9);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(
          cx,
          cy,
          coreR * 1.5,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * prog,
        );
        ctx.stroke();
        for (let i = 0; i < 3; i++) {
          const a = (reduced ? 0 : tt / 900) + (i * Math.PI * 2) / 3;
          const ox = cx + Math.cos(a) * coreR * 1.5;
          const oy = cy + Math.sin(a) * coreR * 1.5;
          ctx.fillStyle = rgba(tint, 0.9);
          ctx.beginPath();
          ctx.arc(ox, oy, Math.max(1.5, base * 0.008), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (s === "complete") {
        ctx.strokeStyle = rgba(tint, ringAlpha);
        ctx.beginPath();
        ctx.arc(cx, cy, coreR * ringScale, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Default twin rings, breathing with the level.
        ctx.strokeStyle = rgba(tint, ringAlpha);
        ctx.beginPath();
        ctx.arc(cx, cy, coreR * 1.35 * ringScale, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = rgba(tint, ringAlpha * 0.55);
        ctx.beginPath();
        ctx.arc(cx, cy, coreR * 1.65 * ringScale, 0, Math.PI * 2);
        ctx.stroke();
      }
    };

    const tick = (t: number) => {
      if (!visible) return;
      draw(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      mq?.removeEventListener("change", syncReduced);
      document.removeEventListener("visibilitychange", onVis);
    };
    // The loop reads live values from refs/motion values; it must not
    // restart when props change — that would visible stutter the orb.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={className} role="img" aria-label={ariaLabel ?? "Voice agent"}>
      <canvas ref={canvasRef} className="aspect-square h-full w-full" />
    </div>
  );
}

export default Dot;
