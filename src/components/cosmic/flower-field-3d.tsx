import { useEffect, useRef } from "react";

// ─── Pure Canvas-2D "3-D perspective" flower field ───────────────────────────
// Works in every environment (no WebGL required).

type Vec3 = { x: number; y: number; z: number };

export function FlowerField3D() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // ── Resize ──────────────────────────────────────────────────────
    function resize() {
      canvas!.width  = canvas!.offsetWidth  * (window.devicePixelRatio || 1);
      canvas!.height = canvas!.offsetHeight * (window.devicePixelRatio || 1);
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // ── Projection ──────────────────────────────────────────────────
    const CAM_Y   = 1.8;   // camera height above ground
    const CAM_Z   = 14;    // camera distance (closer = bigger flowers)
    const FOV_FAC = 520;   // focal length in pixels
    const HORIZON  = 0.42; // horizon as fraction of canvas height (lower = more ground)

    function project(v: Vec3, w: number, h: number): { sx: number; sy: number; scale: number } | null {
      const dz = CAM_Z - v.z;
      if (dz <= 0.05) return null;
      const scale = FOV_FAC / dz;
      const sx = w / 2 + v.x * scale;
      const sy = h * HORIZON - (v.y - CAM_Y) * scale;
      return { sx, sy, scale };
    }

    // ── Perlin-ish noise ────────────────────────────────────────────
    function noise(x: number, y: number) {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const u  = fx * fx * (3 - 2 * fx);
      const v  = fy * fy * (3 - 2 * fy);
      function h(a: number, b: number) {
        let n = (a * 1619 + b * 31337 + 4591) & 0xfffff;
        n = (n ^ (n >> 13)) * 1000003;
        return ((n & 0x7fffffff) / 2147483647.0) - 0.5;
      }
      return (
        h(ix,     iy    ) * (1 - u) * (1 - v) +
        h(ix + 1, iy    ) * u       * (1 - v) +
        h(ix,     iy + 1) * (1 - u) * v       +
        h(ix + 1, iy + 1) * u       * v
      ) * 2;
    }

    // ── Wind ────────────────────────────────────────────────────────
    function windAt(x: number, z: number, t: number) {
      return (
        0.22 * Math.sin(t * 0.8 + x * 0.3 + z * 0.15) +
        0.10 * Math.sin(t * 1.3 + x * 0.18 - z * 0.22) +
        0.06 * Math.sin(t * 2.1 + x * 0.55)
      );
    }

    // ── Rng helper ──────────────────────────────────────────────────
    function seededRng(seed: number) {
      let s = seed;
      return () => { s = (s * 1664525 + 1013904223) & 0xffffffff; return (s >>> 0) / 4294967296; };
    }

    // ── Ground strips (depth-sorted) ────────────────────────────────
    // We draw a tiled ground from far to near
    function drawGround(w: number, h: number, t: number) {
      const strips = 32;
      for (let i = strips; i >= 0; i--) {
        const zFar  = -2 + i * 1.2;
        const zNear = -2 + (i + 1) * 1.2;
        const pFar  = project({ x: 0, y: 0, z: zFar  }, w, h);
        const pNear = project({ x: 0, y: 0, z: zNear }, w, h);
        if (!pFar || !pNear) continue;

        const yFar  = pFar.sy;
        const yNear = pNear.sy;
        const xLFar  = project({ x: -30, y: 0, z: zFar  }, w, h)?.sx ?? 0;
        const xRFar  = project({ x:  30, y: 0, z: zFar  }, w, h)?.sx ?? w;
        const xLNear = project({ x: -30, y: 0, z: zNear }, w, h)?.sx ?? 0;
        const xRNear = project({ x:  30, y: 0, z: zNear }, w, h)?.sx ?? w;

        const depth  = i / strips;
        // ground color: dark rich green → lighter near
        const r = Math.round(20  + depth * 38);
        const g = Math.round(55  + depth * 55);
        const b = Math.round(10  + depth * 22);

        ctx.beginPath();
        ctx.moveTo(xLFar,  yFar);
        ctx.lineTo(xRFar,  yFar);
        ctx.lineTo(xRNear, yNear);
        ctx.lineTo(xLNear, yNear);
        ctx.closePath();
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fill();

        // Draw grass tufts on each strip
        const rng = seededRng(i * 997 + 1);
        const tufts = Math.floor(8 + depth * 14);
        for (let j = 0; j < tufts; j++) {
          const gx = -12 + rng() * 24;
          const gz = zFar + rng() * (zNear - zFar);
          const pp = project({ x: gx, y: 0, z: gz }, w, h);
          if (!pp) continue;
          const sc = pp.scale * 0.012;
          const sw = windAt(gx, gz, t);
          const bladeCount = 3 + Math.floor(rng() * 4);
          for (let b = 0; b < bladeCount; b++) {
            const bx = pp.sx + (rng() - 0.5) * sc * 60;
            const bh = (18 + rng() * 22) * sc;
            const lean = sw * 0.6 + (rng() - 0.5) * 0.3;
            // hue 95–125
            const hue = 95 + rng() * 30;
            const light = 18 + rng() * 22;
            ctx.strokeStyle = `hsl(${hue},58%,${light}%)`;
            ctx.lineWidth = (0.8 + rng() * 1.2) * sc;
            ctx.beginPath();
            ctx.moveTo(bx, pp.sy);
            ctx.quadraticCurveTo(
              bx + lean * bh * 0.5, pp.sy - bh * 0.55,
              bx + lean * bh,       pp.sy - bh
            );
            ctx.stroke();
          }
        }
      }
    }

    // ── Flower palettes ─────────────────────────────────────────────
    const PALETTES = [
      { petal: "#ff6eb4", center: "#ffe066", stroke: "#d04090" }, // pink
      { petal: "#ffffff", center: "#ffd700", stroke: "#cccccc" }, // white daisy
      { petal: "#ff4500", center: "#8b1500", stroke: "#cc2200" }, // red poppy
      { petal: "#c084fc", center: "#ffe066", stroke: "#9b59b6" }, // lavender
      { petal: "#facc15", center: "#ff8c00", stroke: "#ca8a04" }, // yellow
      { petal: "#38bdf8", center: "#ffffff", stroke: "#0ea5e9" }, // blue
      { petal: "#fb923c", center: "#cc2200", stroke: "#ea580c" }, // orange
    ];

    // Draw one flower at projected position
    function drawFlower(
      pp: { sx: number; sy: number; scale: number },
      pal: typeof PALETTES[0],
      phase: number,
      stemH: number,
      wind: number,
      petalCount: number
    ) {
      const sc   = pp.scale * 0.014;
      const sH   = stemH * sc * 80;
      const sway = wind * sH * 0.45;
      const tipX = pp.sx + sway;
      const tipY = pp.sy - sH;

      // Stem
      ctx.strokeStyle = "#3a7a1e";
      ctx.lineWidth   = sc * 5;
      ctx.beginPath();
      ctx.moveTo(pp.sx, pp.sy);
      ctx.quadraticCurveTo(
        pp.sx + sway * 0.5, pp.sy - sH * 0.55,
        tipX, tipY
      );
      ctx.stroke();

      // Leaf
      ctx.fillStyle = "#3d8020";
      const lx = pp.sx + sway * 0.35;
      const ly = pp.sy - sH * 0.42;
      const lr = sc * 14;
      ctx.save();
      ctx.translate(lx + sc * 12, ly);
      ctx.rotate(-0.4 + wind * 0.2);
      ctx.scale(1.3, 0.35);
      ctx.beginPath();
      ctx.arc(0, 0, lr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Petals
      const pr = sc * 18;
      ctx.fillStyle = pal.petal;
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = sc * 1.5;
      for (let p = 0; p < petalCount; p++) {
        const a = (p / petalCount) * Math.PI * 2 + phase * 0.5;
        const px = tipX + Math.cos(a) * pr * 1.15;
        const py = tipY + Math.sin(a) * pr * 0.7;
        ctx.beginPath();
        ctx.ellipse(px, py, pr * 0.95, pr * 0.52, a, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Center disk
      const cr = sc * 12;
      const cg = ctx.createRadialGradient(tipX, tipY, 0, tipX, tipY, cr);
      cg.addColorStop(0, "#fff176");
      cg.addColorStop(0.55, pal.center);
      cg.addColorStop(1, "#7c4a00");
      ctx.beginPath();
      ctx.arc(tipX, tipY, cr, 0, Math.PI * 2);
      ctx.fillStyle = cg;
      ctx.fill();

      // Center dots
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      for (let d = 0; d < 7; d++) {
        const da = (d / 7) * Math.PI * 2 + phase;
        ctx.beginPath();
        ctx.arc(tipX + Math.cos(da) * cr * 0.5, tipY + Math.sin(da) * cr * 0.45, sc * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // ── Build flower instances ───────────────────────────────────────
    const rng0 = seededRng(42);
    const FLOWER_COUNT = 130;
    const flowers = Array.from({ length: FLOWER_COUNT }, (_, i) => {
      const angle = rng0() * Math.PI * 2;
      const dist  = 1.0 + rng0() * 13;
      return {
        x:     Math.cos(angle) * dist,
        z:     Math.sin(angle) * dist * 0.55, // flatten Z spread
        stemH: 0.45 + rng0() * 0.65,
        pal:   PALETTES[Math.floor(rng0() * PALETTES.length)],
        phase: rng0() * Math.PI * 2,
        speed: 0.35 + rng0() * 0.7,
        petals: 5 + Math.floor(rng0() * 5),
      };
    });

    // ── Draw big tree ───────────────────────────────────────────────
    function drawTree(wx: number, wz: number, w: number, h: number, t: number) {
      const base = project({ x: wx, y: 0, z: wz }, w, h);
      if (!base) return;
      const sc    = base.scale * 0.013;
      const trunkH = 120 * sc;
      const wind   = windAt(wx, wz, t) * 0.3;

      // Roots / ground shadow
      const sg = ctx.createRadialGradient(base.sx, base.sy, 0, base.sx, base.sy, 60 * sc);
      sg.addColorStop(0, "rgba(0,20,0,0.35)");
      sg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(base.sx, base.sy, 60 * sc, 18 * sc, 0, 0, Math.PI * 2);
      ctx.fill();

      // Trunk — tapered with bark texture lines
      const tipX = base.sx + wind * trunkH * 0.08;
      const tipY = base.sy - trunkH;

      // Draw bark with gradient
      const trunkW = 18 * sc;
      const barkG = ctx.createLinearGradient(base.sx - trunkW, 0, base.sx + trunkW, 0);
      barkG.addColorStop(0,   "#2a1305");
      barkG.addColorStop(0.25,"#5c3010");
      barkG.addColorStop(0.5, "#7a4518");
      barkG.addColorStop(0.75,"#5c3010");
      barkG.addColorStop(1,   "#2a1305");

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(base.sx - trunkW * 1.4, base.sy);
      ctx.bezierCurveTo(
        base.sx - trunkW * 1.2, base.sy - trunkH * 0.4,
        tipX - trunkW * 0.6, tipY + trunkH * 0.3,
        tipX - trunkW * 0.45, tipY
      );
      ctx.lineTo(tipX + trunkW * 0.45, tipY);
      ctx.bezierCurveTo(
        tipX + trunkW * 0.6, tipY + trunkH * 0.3,
        base.sx + trunkW * 1.2, base.sy - trunkH * 0.4,
        base.sx + trunkW * 1.4, base.sy
      );
      ctx.closePath();
      ctx.fillStyle = barkG;
      ctx.fill();

      // Bark grain lines
      ctx.strokeStyle = "rgba(0,0,0,0.18)";
      for (let k = 0; k < 12; k++) {
        const bx = base.sx - trunkW + (k / 12) * trunkW * 2;
        const start = base.sy - 2;
        const end   = tipY + trunkH * 0.15;
        ctx.lineWidth = 0.5 + Math.random() * 0.8;
        ctx.beginPath();
        ctx.moveTo(bx, start);
        ctx.bezierCurveTo(
          bx + (Math.random() - 0.5) * 5 * sc, start - (end - start) * 0.3,
          bx + wind * trunkH * 0.04 + (Math.random() - 0.5) * 5 * sc, start - (end - start) * 0.6,
          tipX + (bx - base.sx) * 0.35, end
        );
        ctx.stroke();
      }
      ctx.restore();

      // Branches
      const branches = [
        { bx: -0.42, by: 0.62, len: 0.38, a: -1.15, thick: 0.45 },
        { bx:  0.38, by: 0.68, len: 0.34, a:  1.20, thick: 0.40 },
        { bx: -0.18, by: 0.78, len: 0.28, a: -0.85, thick: 0.32 },
        { bx:  0.22, by: 0.82, len: 0.26, a:  0.90, thick: 0.28 },
        { bx:  0.02, by: 0.88, len: 0.22, a: -0.20, thick: 0.24 },
      ];

      for (const br of branches) {
        const brBaseX = base.sx + (tipX - base.sx) * br.by + wind * trunkH * br.by * 0.08;
        const brBaseY = base.sy - trunkH * br.by;
        const brLen   = trunkH * br.len;
        const brAngle = br.a + wind * 0.25;
        const brEndX  = brBaseX + Math.cos(brAngle) * brLen;
        const brEndY  = brBaseY + Math.sin(brAngle) * brLen * 0.6;

        const bbg = ctx.createLinearGradient(brBaseX, brBaseY, brEndX, brEndY);
        bbg.addColorStop(0, "#5c3010");
        bbg.addColorStop(1, "#3a1e08");
        ctx.strokeStyle = bbg;
        ctx.lineWidth = trunkW * br.thick;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(brBaseX, brBaseY);
        ctx.quadraticCurveTo(
          brBaseX + (brEndX - brBaseX) * 0.55 + wind * 8 * sc,
          brBaseY + (brEndY - brBaseY) * 0.5,
          brEndX, brEndY
        );
        ctx.stroke();
      }

      // Foliage clusters
      const clusters = [
        { ox: 0,    oy: -0.06, rx: 48, ry: 38 },
        { ox:-0.44, oy:  0.08, rx: 38, ry: 30 },
        { ox: 0.40, oy:  0.05, rx: 36, ry: 28 },
        { ox:-0.20, oy: -0.18, rx: 32, ry: 26 },
        { ox: 0.25, oy: -0.15, rx: 30, ry: 24 },
        { ox: 0,    oy:  0.18, rx: 42, ry: 34 },
        { ox:-0.12, oy: -0.32, rx: 24, ry: 20 },
        { ox: 0.10, oy: -0.28, rx: 22, ry: 18 },
      ];

      for (const cl of clusters) {
        const clX = tipX + cl.ox * 80 * sc + wind * trunkH * 0.12 * (1 - Math.abs(cl.oy));
        const clY = tipY + cl.oy * 70 * sc;
        const rx  = cl.rx * sc;
        const ry  = cl.ry * sc;

        // Shadow cluster
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.ellipse(clX + 4 * sc, clY + 5 * sc, rx * 1.05, ry * 0.95, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#001800";
        ctx.fill();
        ctx.restore();

        // Main foliage with depth gradient
        const fg = ctx.createRadialGradient(
          clX - rx * 0.25, clY - ry * 0.28, rx * 0.05,
          clX, clY, rx
        );
        fg.addColorStop(0,   "#6ab830");
        fg.addColorStop(0.4, "#3d8020");
        fg.addColorStop(0.75,"#2a5e12");
        fg.addColorStop(1,   "#1a3d0a");
        ctx.beginPath();
        ctx.ellipse(clX, clY, rx, ry, wind * 0.08, 0, Math.PI * 2);
        ctx.fillStyle = fg;
        ctx.fill();

        // Leaf vein texture
        ctx.save();
        ctx.globalAlpha = 0.12;
        ctx.strokeStyle = "#8fe040";
        for (let lv = 0; lv < 6; lv++) {
          const la = (lv / 6) * Math.PI * 2;
          ctx.lineWidth = 0.6 * sc;
          ctx.beginPath();
          ctx.moveTo(clX, clY);
          ctx.lineTo(clX + Math.cos(la) * rx * 0.7, clY + Math.sin(la) * ry * 0.7);
          ctx.stroke();
        }
        ctx.restore();

        // Highlight
        ctx.save();
        ctx.globalAlpha = 0.18;
        ctx.beginPath();
        ctx.ellipse(clX - rx * 0.22, clY - ry * 0.28, rx * 0.45, ry * 0.3, -0.4, 0, Math.PI * 2);
        ctx.fillStyle = "#c8ff80";
        ctx.fill();
        ctx.restore();
      }
    }

    // ── Sky gradient (we just draw on top of the CSS background) ────
    // The canvas is transparent, no sky drawing needed.

    // ── Animation loop ───────────────────────────────────────────────
    let raf: number;
    const start = performance.now();

    function frame() {
      raf = requestAnimationFrame(frame);
      const t = (performance.now() - start) / 1000;
      const w = canvas!.width;
      const h = canvas!.height;

      ctx.clearRect(0, 0, w, h);

      // Ground
      drawGround(w, h, t);

      // Sort flowers + trees by Z (painter's algorithm — draw far first)
      const treeInstances = [
        { wx: -9, wz: 2  },
        { wx:  11, wz: 0  },
      ];

      // Combine flowers and trees into one depth-sorted list
      type DrawCmd =
        | { kind: "flower"; z: number; idx: number }
        | { kind: "tree";   z: number; tidx: number };

      const cmds: DrawCmd[] = [
        ...flowers.map((f, idx) => ({ kind: "flower" as const, z: f.z, idx })),
        ...treeInstances.map((tr, tidx) => ({ kind: "tree" as const, z: tr.wz, tidx })),
      ];
      cmds.sort((a, b) => a.z - b.z); // far (small z) first

      for (const cmd of cmds) {
        if (cmd.kind === "tree") {
          const tr = treeInstances[cmd.tidx];
          drawTree(tr.wx, tr.wz, w, h, t);
        } else {
          const f  = flowers[cmd.idx];
          const pp = project({ x: f.x, y: 0, z: f.z }, w, h);
          if (!pp || pp.sy < 0 || pp.sy > h * 1.1) continue;
          const wind = windAt(f.x, f.z, t) * f.speed;
          drawFlower(pp, f.pal, f.phase, f.stemH, wind, f.petals);
        }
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
      }}
    />
  );
}
