import { useEffect, useRef } from "react";

// Floating petal wind-animation overlay on top of the flower field image

const PETAL_COLORS = [
  "#ff9eb5", "#ffb8c8", "#ffc2d4", // pinks
  "#ffffff", "#fff0f5",             // whites
  "#ffe066", "#ffd700",             // yellows
  "#d4a5f5", "#c084fc", "#b37fef",  // lavenders
  "#ff8c69", "#ffa07a",             // peach/salmon
  "#87ceeb", "#b0e0e6",             // sky blues
  "#98fb98", "#90ee90",             // light greens
];

type Petal = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  rotSpeed: number;
  size: number;
  color: string;
  opacity: number;
  phase: number;
  wobbleAmp: number;
  wobbleFreq: number;
  shape: number; // 0=round, 1=oval, 2=pointed
};

function makePetal(w: number, h: number, fromTop = false): Petal {
  return {
    x: fromTop ? Math.random() * w : -40,
    y: fromTop ? -20 : Math.random() * h * 0.7,
    vx: 0.6 + Math.random() * 1.4,
    vy: 0.05 + Math.random() * 0.25,
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.04,
    size: 6 + Math.random() * 14,
    color: PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)],
    opacity: 0.55 + Math.random() * 0.40,
    phase: Math.random() * Math.PI * 2,
    wobbleAmp: 0.3 + Math.random() * 0.7,
    wobbleFreq: 0.4 + Math.random() * 0.8,
    shape: Math.floor(Math.random() * 3),
  };
}

function drawPetal(
  ctx: CanvasRenderingContext2D,
  p: Petal,
  t: number
) {
  ctx.save();
  ctx.globalAlpha = p.opacity;
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);

  ctx.fillStyle = p.color;
  ctx.shadowColor = p.color;
  ctx.shadowBlur = 4;

  ctx.beginPath();
  if (p.shape === 0) {
    // Round petal
    ctx.ellipse(0, 0, p.size, p.size * 0.62, 0, 0, Math.PI * 2);
  } else if (p.shape === 1) {
    // Oval petal
    ctx.ellipse(0, 0, p.size * 0.55, p.size, 0, 0, Math.PI * 2);
  } else {
    // Pointed petal (like a cherry blossom petal)
    const s = p.size;
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo( s * 0.8,  -s * 0.4,  s * 0.5,  s * 0.3);
    ctx.quadraticCurveTo( 0,         s * 0.8,   0,         s * 0.8);
    ctx.quadraticCurveTo(-s * 0.5,   s * 0.3,  -s * 0.8, -s * 0.4);
    ctx.closePath();
  }
  ctx.fill();

  // Subtle vein highlight
  ctx.globalAlpha = p.opacity * 0.25;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, -p.size * 0.6);
  ctx.lineTo(0,  p.size * 0.6);
  ctx.stroke();

  ctx.restore();
}

export function FlowerField3D() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    function resize() {
      canvas!.width  = canvas!.offsetWidth  * (window.devicePixelRatio || 1);
      canvas!.height = canvas!.offsetHeight * (window.devicePixelRatio || 1);
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Initialise petals
    const PETAL_COUNT = 55;
    const petals: Petal[] = [];

    function getSize() {
      return { w: canvas!.width, h: canvas!.height };
    }

    const { w, h } = getSize();
    for (let i = 0; i < PETAL_COUNT; i++) {
      petals.push(makePetal(w, h, Math.random() > 0.4));
    }

    let raf: number;
    const start = performance.now();

    function frame() {
      raf = requestAnimationFrame(frame);
      const t = (performance.now() - start) / 1000;
      const { w, h } = getSize();

      ctx!.clearRect(0, 0, w, h);

      // Wind gust varies over time
      const windGust = 1 + 0.5 * Math.sin(t * 0.3) + 0.25 * Math.sin(t * 0.7);

      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];

        // Update position
        p.x += p.vx * windGust;
        p.y += p.vy + Math.sin(t * p.wobbleFreq + p.phase) * p.wobbleAmp * 0.4;
        p.rotation += p.rotSpeed * windGust;

        // Reset when off-screen
        if (p.x > w + 60 || p.y > h + 60) {
          petals[i] = makePetal(w, h, Math.random() > 0.3);
        }

        drawPetal(ctx!, p, t);
      }
    }

    frame();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        display: "block",
        pointerEvents: "none",
      }}
    />
  );
}
