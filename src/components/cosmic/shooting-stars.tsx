import { useEffect, useRef } from "react";

type Star = {
  x: number;
  y: number;
  r: number;
  /** Twinkle phase and speed. */
  tw: number;
  ts: number;
};

type Meteor = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Remaining life in seconds. */
  life: number;
  maxLife: number;
  hue: number;
};

/**
 * ShootingStars — the night sky for the homepage.
 *
 * A fixed, full-viewport canvas so the meteors sit behind the hero *and* keep
 * rolling across the whole page as the visitor scrolls, which is the point: the
 * night is not a hero decoration, it is the atmosphere the entire page sits in.
 *
 * Behaviour:
 * - A static twinkling starfield plus occasional meteors with glowing trails.
 * - `prefers-reduced-motion`: renders one static frame of stars, no meteors and no
 *   animation loop at all.
 * - Pauses when the tab is hidden (no wasted frames, no battery drain).
 * - Device-pixel-ratio capped at 2 so 4K screens do not allocate 4× the pixels.
 * - Everything runs inside effects: the JSX is a bare `<canvas>`, so server
 *   rendering and hydration are unaffected.
 */
export function ShootingStars({
  className = "",
  /** Roughly how many background stars per megapixel of viewport. */
  density = 90,
}: {
  className?: string;
  density?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stars: Star[] = [];
    let meteors: Meteor[] = [];
    let raf = 0;
    let running = false;
    let last = 0;
    let spawnIn = 0.4;
    let width = 0;
    let height = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas!.width = Math.round(width * dpr);
      canvas!.height = Math.round(height * dpr);
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.round(((width * height) / 1_000_000) * density * 10);
      stars = Array.from({ length: Math.min(420, Math.max(60, count)) }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 1.15 + 0.25,
        tw: Math.random() * Math.PI * 2,
        ts: 0.4 + Math.random() * 1.4,
      }));
    }

    function drawStars(t: number) {
      const c = ctx!;
      for (const s of stars) {
        const alpha = 0.28 + 0.5 * (0.5 + 0.5 * Math.sin(s.tw + t * s.ts));
        c.beginPath();
        c.fillStyle = `rgba(226, 240, 255, ${alpha.toFixed(3)})`;
        c.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        c.fill();
      }
    }

    function spawnMeteor() {
      // Enter from the upper band and streak down-across, like real meteors.
      const fromLeft = Math.random() > 0.35;
      const speed = 420 + Math.random() * 520;
      const angle = (fromLeft ? 24 : 156) + (Math.random() * 14 - 7);
      const rad = (angle * Math.PI) / 180;
      meteors.push({
        x: fromLeft ? Math.random() * width * 0.8 : width * (0.2 + Math.random() * 0.8),
        y: Math.random() * height * 0.45,
        vx: Math.cos(rad) * speed,
        vy: Math.abs(Math.sin(rad)) * speed * 0.62,
        life: 0,
        maxLife: 1.1 + Math.random() * 0.9,
        hue: Math.random() > 0.8 ? 190 : 205,
      });
    }

    function drawMeteors(dt: number) {
      const c = ctx!;
      meteors = meteors.filter((m) => m.life < m.maxLife && m.y < height + 120);
      for (const m of meteors) {
        m.life += dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;

        const fade = Math.sin((m.life / m.maxLife) * Math.PI);
        const tail = 0.16;
        const tx = m.x - m.vx * tail;
        const ty = m.y - m.vy * tail;

        const grad = c.createLinearGradient(m.x, m.y, tx, ty);
        grad.addColorStop(0, `hsla(${m.hue}, 100%, 88%, ${(0.95 * fade).toFixed(3)})`);
        grad.addColorStop(0.35, `hsla(${m.hue}, 96%, 72%, ${(0.4 * fade).toFixed(3)})`);
        grad.addColorStop(1, "hsla(205, 90%, 60%, 0)");

        c.strokeStyle = grad;
        c.lineWidth = 1.9;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(m.x, m.y);
        c.lineTo(tx, ty);
        c.stroke();

        // Bright head.
        c.beginPath();
        c.fillStyle = `hsla(${m.hue}, 100%, 94%, ${(0.9 * fade).toFixed(3)})`;
        c.arc(m.x, m.y, 1.5, 0, Math.PI * 2);
        c.fill();
      }
    }

    function frame(now: number) {
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      const t = now / 1000;

      ctx!.clearRect(0, 0, width, height);
      drawStars(t);

      spawnIn -= dt;
      if (spawnIn <= 0) {
        spawnMeteor();
        spawnIn = 0.5 + Math.random() * 1.6;
      }
      drawMeteors(dt);

      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (running) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }

    function renderStatic() {
      // Reduced motion: one honest still frame, no loop.
      ctx!.clearRect(0, 0, width, height);
      drawStars(1.3);
    }

    resize();
    if (reduced.matches) {
      renderStatic();
    } else {
      start();
    }

    const onResize = () => {
      resize();
      if (reduced.matches) renderStatic();
    };
    const onVisibility = () => {
      if (reduced.matches) return;
      if (document.hidden) stop();
      else start();
    };
    const onMotionChange = () => {
      if (reduced.matches) {
        stop();
        renderStatic();
      } else {
        meteors = [];
        start();
      }
    };

    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    reduced.addEventListener("change", onMotionChange);

    return () => {
      stop();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      reduced.removeEventListener("change", onMotionChange);
    };
  }, [density]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 ${className}`}
    />
  );
}
