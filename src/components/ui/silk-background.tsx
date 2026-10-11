"use client";

import { useEffect, useRef } from "react";

/**
 * SilkBackground — an original flowing-silk canvas animation.
 *
 * Deep black base with layered sine-wave silk ribbons in violet/indigo/purple,
 * plus a fine animated noise shimmer that reads as fabric texture.
 * Pure Canvas 2D + requestAnimationFrame; no extra dependencies.
 * DPR-aware, resizes cleanly, and renders a single static frame when the user
 * prefers reduced motion.
 */

type Ribbon = {
  /** base vertical position as a fraction of height */
  base: number;
  /** wave amplitude in px (scaled by height) */
  amp: number;
  /** ribbon thickness in px (scaled by height) */
  thick: number;
  /** spatial frequencies of the two sine components */
  f1: number;
  f2: number;
  /** drift speeds */
  s1: number;
  s2: number;
  /** phase offsets */
  p1: number;
  p2: number;
  /** silk color stops [inner, outer] */
  c0: string;
  c1: string;
  /** peak alpha */
  alpha: number;
};

const RIBBONS: Ribbon[] = [
  { base: 0.22, amp: 0.09, thick: 0.34, f1: 1.6, f2: 3.1, s1: 0.16, s2: 0.10, p1: 0.0, p2: 1.7, c0: "rgba(129,140,248,0.55)", c1: "rgba(129,140,248,0)", alpha: 0.16 },
  { base: 0.38, amp: 0.11, thick: 0.42, f1: 1.2, f2: 2.6, s1: 0.12, s2: 0.14, p1: 2.1, p2: 0.4, c0: "rgba(167,139,250,0.6)", c1: "rgba(167,139,250,0)", alpha: 0.20 },
  { base: 0.55, amp: 0.08, thick: 0.30, f1: 2.0, f2: 3.8, s1: 0.20, s2: 0.08, p1: 4.2, p2: 2.9, c0: "rgba(99,102,241,0.65)", c1: "rgba(99,102,241,0)", alpha: 0.22 },
  { base: 0.70, amp: 0.12, thick: 0.46, f1: 1.4, f2: 2.9, s1: 0.10, s2: 0.16, p1: 1.3, p2: 5.1, c0: "rgba(192,132,252,0.5)", c1: "rgba(192,132,252,0)", alpha: 0.15 },
  { base: 0.85, amp: 0.07, thick: 0.28, f1: 1.9, f2: 3.4, s1: 0.18, s2: 0.12, p1: 3.3, p2: 0.9, c0: "rgba(139,92,246,0.55)", c1: "rgba(139,92,246,0)", alpha: 0.18 },
  { base: 0.48, amp: 0.16, thick: 0.60, f1: 0.9, f2: 2.1, s1: 0.07, s2: 0.09, p1: 5.6, p2: 3.8, c0: "rgba(76,29,149,0.7)", c1: "rgba(76,29,149,0)", alpha: 0.24 },
];

const NOISE_SIZE = 140;

export function SilkBackground({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let raf = 0;
    let w = 0;
    let h = 0;
    let t = Math.random() * 100;

    // Fine-grain noise tile for the fabric shimmer
    const noiseTile = document.createElement("canvas");
    noiseTile.width = NOISE_SIZE;
    noiseTile.height = NOISE_SIZE;
    const nctx = noiseTile.getContext("2d");
    const noiseData = nctx?.createImageData(NOISE_SIZE, NOISE_SIZE);
    if (nctx && noiseData) {
      const d = noiseData.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = 110 + Math.random() * 90;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v + 10;
        d[i + 3] = 255;
      }
      nctx.putImageData(noiseData, 0, 0);
    }

    const resize = () => {
      // Cap DPR for perf on mobile GPUs
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cw = window.innerWidth;
      const ch = window.innerHeight;
      w = Math.floor(cw * dpr);
      h = Math.floor(ch * dpr);
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;
    };

    const ribbonY = (r: Ribbon, x: number, time: number): number => {
      const nx = x / w;
      return (
        r.base * h +
        Math.sin(nx * Math.PI * 2 * r.f1 + time * r.s1 + r.p1) * r.amp * h +
        Math.sin(nx * Math.PI * 2 * r.f2 - time * r.s2 + r.p2) * r.amp * h * 0.45
      );
    };

    const drawRibbon = (r: Ribbon, time: number) => {
      const step = Math.max(6, Math.floor(w / 160));
      const thick = r.thick * h;
      const yTop: number[] = [];
      for (let x = 0; x <= w + step; x += step) yTop.push(ribbonY(r, x, time));

      const grad = ctx.createLinearGradient(0, r.base * h - thick / 2, 0, r.base * h + thick / 2);
      grad.addColorStop(0, r.c1);
      grad.addColorStop(0.5, r.c0);
      grad.addColorStop(1, r.c1);

      ctx.save();
      ctx.globalAlpha = r.alpha;
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = grad;
      ctx.beginPath();
      let x = 0;
      ctx.moveTo(0, yTop[0] - thick / 2);
      for (let i = 0; i < yTop.length; i++, x += step) ctx.lineTo(x, yTop[i] - thick / 2);
      for (let i = yTop.length - 1, xx = w; i >= 0; i--, xx -= step)
        ctx.lineTo(xx, yTop[i] + thick / 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const frame = () => {
      // Base: near-black with a faint violet lift
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#060609");
      bg.addColorStop(0.5, "#08070d");
      bg.addColorStop(1, "#050508");
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      for (const r of RIBBONS) drawRibbon(r, t);

      // Fabric shimmer: drifting noise at very low alpha
      if (nctx) {
        const scale = Math.max(w, h) / NOISE_SIZE;
        const ox = (t * 12) % NOISE_SIZE;
        const oy = (t * 7) % NOISE_SIZE;
        ctx.save();
        ctx.globalAlpha = 0.05;
        ctx.globalCompositeOperation = "overlay";
        for (let yy = -1; yy <= h / (NOISE_SIZE * scale) + 1; yy++) {
          for (let xx = -1; xx <= w / (NOISE_SIZE * scale) + 1; xx++) {
            ctx.drawImage(
              noiseTile,
              xx * NOISE_SIZE * scale - ox * scale,
              yy * NOISE_SIZE * scale - oy * scale,
              NOISE_SIZE * scale,
              NOISE_SIZE * scale,
            );
          }
        }
        ctx.restore();
      }

      // Vignette to keep focus center
      const vg = ctx.createRadialGradient(
        w / 2, h * 0.42, Math.min(w, h) * 0.25,
        w / 2, h / 2, Math.max(w, h) * 0.75,
      );
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,0.55)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      if (!reduceMotion) {
        t += 0.016;
        raf = requestAnimationFrame(frame);
      }
    };

    resize();
    frame();
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`pointer-events-none fixed inset-0 z-0 ${className}`}
    />
  );
}
