import { useEffect, useRef } from "react";

/**
 * Animated dot-field backdrop for the admin console — a slow indigo wave
 * drifting through a grid of dots on near-black, in the spirit of the dot
 * backgrounds on 21st.dev. Canvas-based and DPR-aware; pauses while the tab
 * is hidden, and renders one static frame under prefers-reduced-motion.
 */
export function AdminBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const GAP = 26;
    let w = 0;
    let h = 0;
    let raf = 0;
    let running = true;

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      const cols = Math.ceil(w / GAP) + 1;
      const rows = Math.ceil(h / GAP) + 1;
      for (let ix = 0; ix < cols; ix++) {
        for (let iy = 0; iy < rows; iy++) {
          const x = ix * GAP;
          const y = iy * GAP;
          const wave =
            0.5 +
            0.5 *
              Math.sin(x * 0.012 + t * 0.00055) *
              Math.cos(y * 0.01 - t * 0.00038);
          const twinkle = 0.5 + 0.5 * Math.sin(t * 0.0011 + (ix * 7 + iy * 13));
          const a = 0.04 + wave * 0.16 + twinkle * 0.05;
          const r = 1 + wave * 1.3;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(139, 141, 255, ${a.toFixed(3)})`;
          ctx.fill();
        }
      }
    };

    const loop = (t: number) => {
      if (running) draw(t);
      raf = requestAnimationFrame(loop);
    };

    const onVisibility = () => {
      running = document.visibilityState === "visible";
    };

    resize();
    window.addEventListener("resize", resize);
    if (reduced) {
      draw(1200);
    } else {
      raf = requestAnimationFrame(loop);
      document.addEventListener("visibilitychange", onVisibility);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{
        background:
          "radial-gradient(1100px 520px at 85% -10%, rgba(99,102,241,0.22), transparent 60%), radial-gradient(900px 480px at -10% 110%, rgba(99,102,241,0.14), transparent 60%), #070709",
      }}
    >
      <canvas ref={ref} className="absolute inset-0" />
    </div>
  );
}
