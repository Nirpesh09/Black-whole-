// NeuralVortexBackground — a full-bleed canvas rendering a dark swirling
// particle vortex whose center drifts toward the cursor. DevicePixelRatio is
// capped at 2, rendering pauses when the canvas is offscreen
// (IntersectionObserver), and exactly one static frame is drawn under
// prefers-reduced-motion.

import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

interface NeuralVortexBackgroundProps {
  className?: string;
  particleCount?: number;
  opacity?: number;
}

interface VortexParticle {
  angle: number;
  radius: number;
  speed: number;
  size: number;
  hue: number;
  alpha: number;
}

/** Violet → fuchsia palette for the dark premium aesthetic. */
const HUES = [265, 280, 295, 310];

export function NeuralVortexBackground({
  className,
  particleCount = 130,
  opacity = 1,
}: NeuralVortexBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
    let w = 0;
    let h = 0;
    let raf = 0;
    let running = true;
    const rand = (a: number, b: number) => a + Math.random() * (b - a);

    const make = (maxRadius: number): VortexParticle => ({
      angle: rand(0, Math.PI * 2),
      radius: rand(24, Math.max(48, maxRadius)),
      speed: rand(0.002, 0.012),
      size: rand(0.6, 2.4),
      hue: HUES[Math.floor(Math.random() * HUES.length)] ?? 275,
      alpha: rand(0.25, 0.9),
    });

    let parts: VortexParticle[] = [];
    // Vortex center eases toward the pointer; starts at the canvas center.
    const center = { x: 0.5, y: 0.5 };
    const target = { x: 0.5, y: 0.5 };

    function resize() {
      const rect = canvas!.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw() {
      ctx!.clearRect(0, 0, w, h);
      center.x += (target.x - center.x) * 0.04;
      center.y += (target.y - center.y) * 0.04;
      const cx = center.x * w;
      const cy = center.y * h;
      const maxR = Math.hypot(w, h) / 2;
      for (const p of parts) {
        // Inner particles orbit faster; everything drifts slowly inward and is
        // respawned at the rim so the vortex never empties.
        p.angle += p.speed * (1.6 - p.radius / maxR);
        p.radius -= 0.12;
        if (p.radius < 8) {
          const fresh = make(maxR);
          p.angle = fresh.angle;
          p.radius = rand(maxR * 0.7, maxR);
          p.speed = fresh.speed;
          p.size = fresh.size;
          p.hue = fresh.hue;
          p.alpha = fresh.alpha;
        }
        const x = cx + Math.cos(p.angle) * p.radius;
        // Elliptical squash sells the "looking into a well" perspective.
        const y = cy + Math.sin(p.angle) * p.radius * 0.72;
        const fade = Math.max(0, 1 - p.radius / maxR);
        ctx!.fillStyle = `hsla(${p.hue}, 90%, 68%, ${(p.alpha * fade).toFixed(3)})`;
        ctx!.beginPath();
        ctx!.arc(x, y, p.size, 0, Math.PI * 2);
        ctx!.fill();
      }
      // Soft core glow at the vortex heart.
      const g = ctx!.createRadialGradient(cx, cy, 0, cx, cy, 120);
      g.addColorStop(0, "rgba(167, 139, 250, 0.20)");
      g.addColorStop(1, "rgba(167, 139, 250, 0)");
      ctx!.fillStyle = g;
      ctx!.fillRect(cx - 120, cy - 120, 240, 240);
    }

    function frame() {
      if (!running) return;
      draw();
      raf = requestAnimationFrame(frame);
    }

    function onPointer(e: PointerEvent) {
      const rect = canvas!.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      target.x = (e.clientX - rect.left) / rect.width;
      target.y = (e.clientY - rect.top) / rect.height;
    }

    const onResize = () => {
      resize();
      if (reduceMotion) draw();
    };

    resize();
    parts = Array.from({ length: particleCount }, () => make(Math.hypot(w, h) / 2));
    window.addEventListener("resize", onResize);

    if (reduceMotion) {
      // One static frame, no animation loop, no pointer tracking.
      draw();
      return () => window.removeEventListener("resize", onResize);
    }

    window.addEventListener("pointermove", onPointer, { passive: true });
    const io = new IntersectionObserver(
      ([entry]) => {
        const visible = entry?.isIntersecting ?? true;
        if (visible && !running) {
          running = true;
          frame();
        } else if (!visible && running) {
          running = false;
          cancelAnimationFrame(raf);
        }
      },
      { threshold: 0 },
    );
    io.observe(canvas);
    frame();

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("resize", onResize);
      io.disconnect();
    };
  }, [particleCount]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{ opacity }}
      className={cn("pointer-events-none absolute inset-0 h-full w-full", className)}
    />
  );
}
