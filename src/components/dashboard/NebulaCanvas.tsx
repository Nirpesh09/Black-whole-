import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

type Star = { x: number; y: number; r: number; phase: number; speed: number; tint: number };
type Ember = { angle: number; speed: number; size: number; wobble: number; drift: number };

const TINTS: [number, number, number][] = [
  [200, 233, 242], // pale
  [148, 210, 226], // cyan
  [186, 166, 246], // violet
];

/**
 * The dashboard sky: a parallax star field with a softly-glowing event
 * horizon — an accretion ring of embers orbiting the composer. Pure canvas,
 * ~500 draw calls per frame at 60fps, and it renders a single static frame
 * for users who prefer reduced motion.
 */
export function NebulaCanvas({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let running = true;

    const stars: Star[] = [];
    const embers: Ember[] = [];
    const STAR_COUNT = 190;
    const EMBER_COUNT = 260;

    function seed() {
      stars.length = 0;
      for (let i = 0; i < STAR_COUNT; i++) {
        stars.push({
          x: Math.random(),
          y: Math.random(),
          r: 0.4 + Math.random() * 1.1,
          phase: Math.random() * Math.PI * 2,
          speed: 0.4 + Math.random() * 1.2,
          tint: Math.floor(Math.random() * TINTS.length),
        });
      }
      embers.length = 0;
      for (let i = 0; i < EMBER_COUNT; i++) {
        // Slow inner ring, fast leading edge — the ring should feel like it
        // is being whipped around the singularity rather than ticked.
        embers.push({
          angle: (i / EMBER_COUNT) * Math.PI * 2,
          speed: (0.14 + Math.random() * 0.1) * (i % 2 === 0 ? 1 : -1),
          size: 0.5 + Math.random() * 1.4,
          wobble: 0.75 + Math.random() * 0.5,
          drift: Math.random(),
        });
      }
    }

    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function lerp(a: number, b: number, t: number) {
      return a + (b - a) * t;
    }

    function emberColor(t: number): string {
      // cyan → violet → magenta sweep around the ring
      const stops: [number, number, number][] = [
        [34, 211, 238],
        [139, 92, 246],
        [232, 121, 249],
        [34, 211, 238],
      ];
      const seg = t * (stops.length - 1);
      const i = Math.min(Math.floor(seg), stops.length - 2);
      const f = seg - i;
      const a = stops[i];
      const b = stops[i + 1];
      return `${Math.round(lerp(a[0], b[0], f))},${Math.round(
        lerp(a[1], b[1], f),
      )},${Math.round(lerp(a[2], b[2], f))}`;
    }

    let time = 0;

    function draw() {
      if (!ctx) return;
      time += 0.016;
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height * 0.54;

      // ── Deep-space nebula washes (three soft radial gradients) ─────────
      const washes: [number, number, number, string][] = [
        [0.18, 0.18, 0.42, "rgba(56,189,248,0.10)"],
        [0.86, 0.3, 0.4, "rgba(139,92,246,0.10)"],
        [0.5, 0.95, 0.5, "rgba(14,165,233,0.05)"],
      ];
      for (const [fx, fy, fr, color] of washes) {
        const px = cx + Math.sin(time * 0.18 + fx * 9) * 30;
        const py = height * fy + Math.cos(time * 0.14 + fy * 7) * 24;
        const rad = Math.max(width, height) * fr;
        const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
        g.addColorStop(0, color);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }

      // ── Stars ───────────────────────────────────────────────────────────
      for (const s of stars) {
        const tw = 0.5 + 0.5 * Math.sin(time * s.speed + s.phase);
        const [r, g, b] = TINTS[s.tint];
        ctx.fillStyle = `rgba(${r},${g},${b},${0.16 + tw * 0.5})`;
        const x = s.x * width;
        const y = s.y * height;
        ctx.beginPath();
        ctx.arc(x, y, s.r * (0.7 + tw * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }

      // ── The event horizon ───────────────────────────────────────────────
      const rx = Math.min(width * 0.36, 560);
      const ry = rx * 0.3;
      const tilt = -0.22; // radians, gives the ring its cinematic slant

      // core glow
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx * 0.55);
      core.addColorStop(0, "rgba(34,211,238,0.12)");
      core.addColorStop(0.5, "rgba(139,92,246,0.07)");
      core.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.8, ry * 2.1, tilt, 0, Math.PI * 2);
      ctx.fill();

      // embers on the ring
      for (const e of embers) {
        const a = e.angle + time * e.speed * 0.5;
        const w = 1 + Math.sin(time * 0.9 + e.drift * 8) * 0.045;
        const ox = Math.cos(a) * rx * w;
        const oy = Math.sin(a) * ry * w;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const px = cx + ox * cosT - oy * sinT;
        const py = cy + ox * sinT + oy * cosT;
        const base = emberColor(e.angle / (Math.PI * 2));
        const depth = 0.5 + 0.5 * Math.sin(a); // back dim, front bright
        ctx.fillStyle = `rgba(${base},${0.18 + depth * 0.62})`;
        ctx.beginPath();
        ctx.arc(px, py, e.size * e.wobble * (0.8 + depth * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }

      // the ring itself — two hairline strokes, bright on the leading edge
      for (const [alpha, blur, widthFactor] of [
        [0.22, 18, 1.0],
        [0.5, 0, 0.4],
      ] as const) {
        ctx.save();
        ctx.strokeStyle = `rgba(125,211,252,${alpha})`;
        if (blur) ctx.shadowColor = "rgba(34,211,238,0.55)";
        if (blur) ctx.shadowBlur = blur;
        ctx.lineWidth = widthFactor;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, tilt, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    function loop() {
      if (!running) return;
      draw();
      if (!reduce) raf = requestAnimationFrame(loop);
    }

    function onVisibility() {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!reduce) {
        running = true;
        raf = requestAnimationFrame(loop);
      }
    }

    seed();
    resize();
    draw();
    if (!reduce) raf = requestAnimationFrame(loop);

    const observer = new ResizeObserver(() => {
      resize();
      draw();
    });
    if (canvas.parentElement) observer.observe(canvas.parentElement);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reduce]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      aria-hidden="true"
      style={{ display: "block" }}
    />
  );
}
