import { useEffect, useRef, Suspense, lazy } from "react";

const FlowerField3D = lazy(() =>
  import("./flower-field-3d").then((m) => ({ default: m.FlowerField3D }))
);

function StarCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    function resize() {
      canvas!.width = window.innerWidth;
      canvas!.height = window.innerHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    const stars = Array.from({ length: 220 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() * 1.4 + 0.2,
      phase: Math.random() * Math.PI * 2,
      speed: Math.random() * 0.5 + 0.15,
    }));

    let raf: number;
    let t = 0;

    function draw() {
      t += 0.01;
      ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
      for (const s of stars) {
        const alpha = 0.15 + 0.65 * (Math.sin(t * s.speed + s.phase) * 0.5 + 0.5);
        const r = s.r * (0.8 + 0.4 * (Math.sin(t * s.speed * 0.7 + s.phase) * 0.5 + 0.5));
        const cx = s.x * canvas!.width;
        const cy = s.y * canvas!.height * 0.55;
        ctx!.beginPath();
        ctx!.arc(cx, cy, r, 0, Math.PI * 2);
        ctx!.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx!.fill();
      }
      raf = requestAnimationFrame(draw);
    }
    draw();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
    />
  );
}

export function HomeBackground({ entered: _entered }: { entered?: boolean }) {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">

      {/* ── Sky gradient — dusk into green horizon ── */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `
            radial-gradient(ellipse 120% 60% at 50% 0%, #0d0a2e 0%, transparent 55%),
            radial-gradient(ellipse 80% 50% at 20% 30%, #1a0a3d 0%, transparent 55%),
            radial-gradient(ellipse 80% 50% at 80% 20%, #071428 0%, transparent 55%),
            linear-gradient(to bottom,
              #04040f 0%,
              #090618 15%,
              #100b28 30%,
              #1c1230 45%,
              #2e1a42 57%,
              #3d2250 65%,
              #5a3460 72%,
              #7a4870 78%,
              #a0706a 83%,
              #c49060 87%,
              #d4b848 90%,
              #8ab820 93%,
              #4a9010 96%,
              #286008 100%
            )
          `,
        }}
      />

      {/* Aurora shimmer left */}
      <div
        style={{
          position: "absolute",
          top: "-10%", left: "-5%",
          width: "55%", height: "60%",
          background: "radial-gradient(ellipse at 30% 20%, rgba(70,40,180,0.28) 0%, transparent 65%)",
          filter: "blur(60px)",
        }}
      />
      {/* Aurora shimmer right */}
      <div
        style={{
          position: "absolute",
          top: "-5%", right: "-8%",
          width: "50%", height: "55%",
          background: "radial-gradient(ellipse at 70% 15%, rgba(20,80,160,0.22) 0%, transparent 60%)",
          filter: "blur(70px)",
        }}
      />

      {/* Stars (top 55% only) */}
      <StarCanvas />

      {/* Golden horizon glow */}
      <div
        style={{
          position: "absolute",
          bottom: "28%",
          left: "50%",
          transform: "translateX(-50%)",
          width: "120%",
          height: "22%",
          background: "radial-gradient(ellipse at 50% 100%, rgba(255,200,80,0.38) 0%, rgba(200,130,60,0.20) 40%, transparent 75%)",
          filter: "blur(28px)",
        }}
      />

      {/* ── 3-D Flower Field canvas — bottom 68% ── */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "68%",
        }}
      >
        <Suspense fallback={null}>
          <FlowerField3D />
        </Suspense>
      </div>

      {/* Sky-to-field blend: fade the flower field's top edge smoothly */}
      <div
        style={{
          position: "absolute",
          bottom: "60%",
          left: 0,
          right: 0,
          height: "16%",
          background: "linear-gradient(to bottom, rgba(4,4,15,1) 0%, transparent 100%)",
          pointerEvents: "none",
        }}
      />

      {/* Bottom vignette to ground the scene */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "10%",
          background: "linear-gradient(to top, rgba(0,12,2,0.88), transparent)",
        }}
      />
    </div>
  );
}
