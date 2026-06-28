import { useEffect, useRef } from "react";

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
        const cy = s.y * canvas!.height * 0.72; // stars only in top 72%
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
      {/* Rich cosmic gradient — deep dusk sky, top to bottom */}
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
              #090618 18%,
              #100b28 35%,
              #150a22 52%,
              #1c1030 65%,
              #2a1840 75%,
              #3d2255 82%,
              #4a2b60 88%,
              #6b3d7a 93%,
              #8a5590 96%,
              #b07fa8 98%,
              #d4b4c8 100%
            )
          `,
        }}
      />

      {/* Subtle aurora shimmer — upper left */}
      <div
        style={{
          position: "absolute",
          top: "-10%",
          left: "-5%",
          width: "55%",
          height: "60%",
          background:
            "radial-gradient(ellipse at 30% 20%, rgba(70,40,180,0.28) 0%, transparent 65%)",
          filter: "blur(60px)",
        }}
      />
      {/* Aurora shimmer — upper right */}
      <div
        style={{
          position: "absolute",
          top: "-5%",
          right: "-8%",
          width: "50%",
          height: "55%",
          background:
            "radial-gradient(ellipse at 70% 15%, rgba(20,80,160,0.22) 0%, transparent 60%)",
          filter: "blur(70px)",
        }}
      />

      {/* Twinkling stars (top 70% only) */}
      <StarCanvas />

      {/* Warm horizon glow — bottom center */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: "50%",
          transform: "translateX(-50%)",
          width: "90%",
          height: "38%",
          background:
            "radial-gradient(ellipse at 50% 100%, rgba(220,150,200,0.45) 0%, rgba(160,90,170,0.25) 35%, transparent 70%)",
          filter: "blur(30px)",
        }}
      />

      {/* Ground darkening */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "15%",
          background:
            "linear-gradient(to top, rgba(0,0,8,0.92), transparent)",
        }}
      />
    </div>
  );
}
