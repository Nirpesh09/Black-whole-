import { useRef } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { MousePointer2, Square, Circle, Type, Pen, StickyNote, Users } from "lucide-react";

// ─── Live, interactive, animated-3D whiteboard mock ─────────────────────────────
// Tilts toward the pointer (perspective 3D) and shows collaborators drawing in
// real time: moving cursors, sticky notes floating in, an SVG connector drawing
// itself, and a soft pulsing "presence" ring.

type Collaborator = {
  name: string;
  color: string;
  path: { x: number[]; y: number[] };
  duration: number;
};

const COLLABORATORS: Collaborator[] = [
  { name: "Aria",  color: "#16A34A", path: { x: [18, 46, 30, 18], y: [22, 40, 66, 22] }, duration: 11 },
  { name: "Ken",   color: "#7C3AED", path: { x: [72, 54, 80, 72], y: [30, 62, 44, 30] }, duration: 13 },
  { name: "Mira",  color: "#0EA5E9", path: { x: [40, 66, 52, 40], y: [72, 50, 78, 72] }, duration: 15 },
];

const NOTES = [
  { x: "12%", y: "20%", rot: -6,  bg: "#FEF3C7", text: "User research" },
  { x: "60%", y: "16%", rot: 4,   bg: "#DCFCE7", text: "MVP scope" },
  { x: "26%", y: "58%", rot: -3,  bg: "#E0F2FE", text: "Launch plan" },
  { x: "64%", y: "60%", rot: 7,   bg: "#F3E8FF", text: "Q3 roadmap" },
];

export function LiveWhiteboard() {
  const wrapRef = useRef<HTMLDivElement>(null);

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotX = useSpring(useTransform(my, [-0.5, 0.5], [8, -8]), { stiffness: 120, damping: 16 });
  const rotY = useSpring(useTransform(mx, [-0.5, 0.5], [-10, 10]), { stiffness: 120, damping: 16 });

  function handleMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    mx.set((e.clientX - rect.left) / rect.width - 0.5);
    my.set((e.clientY - rect.top) / rect.height - 0.5);
  }
  function handleLeave() {
    mx.set(0);
    my.set(0);
  }

  return (
    <div
      ref={wrapRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{ perspective: 1400, width: "100%" }}
    >
      <motion.div
        style={{
          rotateX: rotX,
          rotateY: rotY,
          transformStyle: "preserve-3d",
          position: "relative",
          borderRadius: 22,
          overflow: "hidden",
          border: "1px solid rgba(15,23,42,0.08)",
          background: "#FFFFFF",
          boxShadow: "0 40px 90px -40px rgba(15,23,42,0.35), 0 8px 30px -12px rgba(15,23,42,0.15)",
        }}
      >
        {/* toolbar */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", borderBottom: "1px solid rgba(15,23,42,0.06)", background: "rgba(255,255,255,0.9)", backdropFilter: "blur(6px)" }}>
          <div style={{ display: "flex", gap: 6 }}>
            {[MousePointer2, Pen, Square, Circle, Type, StickyNote].map((Icon, i) => (
              <div key={i} style={{ width: 32, height: 32, borderRadius: 9, display: "grid", placeItems: "center", background: i === 1 ? "rgba(22,163,74,0.12)" : "transparent", color: i === 1 ? "#16A34A" : "#64748B", border: i === 1 ? "1px solid rgba(22,163,74,0.25)" : "1px solid transparent" }}>
                <Icon size={16} />
              </div>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ display: "flex", marginRight: 2 }}>
              {COLLABORATORS.map((c, i) => (
                <div key={c.name} style={{ width: 26, height: 26, borderRadius: "50%", background: c.color, color: "#fff", fontSize: 11, fontWeight: 700, display: "grid", placeItems: "center", border: "2px solid #fff", marginLeft: i === 0 ? 0 : -8 }}>
                  {c.name.charAt(0)}
                </div>
              ))}
            </div>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 600, color: "#16A34A", background: "rgba(22,163,74,0.10)", padding: "4px 9px", borderRadius: 999 }}>
              <Users size={12} /> 3 live
            </span>
          </div>
        </div>

        {/* canvas */}
        <div style={{ position: "relative", height: 380, background: "#FBFDFC", backgroundImage: "radial-gradient(rgba(15,23,42,0.10) 1px, transparent 1px)", backgroundSize: "22px 22px", overflow: "hidden" }}>
          {/* connector that draws itself */}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
            <motion.path
              d="M22 30 C 40 20, 58 40, 66 26"
              fill="none"
              stroke="#16A34A"
              strokeWidth="0.6"
              strokeLinecap="round"
              strokeDasharray="1 1"
              initial={{ pathLength: 0, opacity: 0 }}
              whileInView={{ pathLength: 1, opacity: 0.7 }}
              viewport={{ once: true }}
              transition={{ duration: 1.6, ease: "easeInOut" }}
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* sticky notes */}
          {NOTES.map((n, i) => (
            <motion.div
              key={n.text}
              initial={{ opacity: 0, scale: 0.6, y: 12 }}
              whileInView={{ opacity: 1, scale: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.2 + i * 0.18, type: "spring", stiffness: 220, damping: 18 }}
              style={{ position: "absolute", left: n.x, top: n.y, transform: `rotate(${n.rot}deg)`, transformStyle: "preserve-3d" }}
            >
              <motion.div
                animate={{ y: [0, -5, 0] }}
                transition={{ duration: 4 + i, repeat: Infinity, ease: "easeInOut" }}
                style={{ width: 132, padding: "12px 12px 16px", borderRadius: 10, background: n.bg, boxShadow: "0 12px 24px -12px rgba(15,23,42,0.4)", fontSize: 12.5, fontWeight: 600, color: "#334155", transform: "translateZ(30px)" }}
              >
                {n.text}
                <div style={{ marginTop: 8, height: 4, width: "60%", borderRadius: 2, background: "rgba(15,23,42,0.12)" }} />
              </motion.div>
            </motion.div>
          ))}

          {/* live remote cursors */}
          {COLLABORATORS.map((c) => (
            <motion.div
              key={c.name}
              aria-hidden
              animate={{ left: c.path.x.map((v) => `${v}%`), top: c.path.y.map((v) => `${v}%`) }}
              transition={{ duration: c.duration, repeat: Infinity, ease: "easeInOut" }}
              style={{ position: "absolute", zIndex: 5, transform: "translateZ(60px)", pointerEvents: "none" }}
            >
              <MousePointer2 size={20} style={{ color: c.color, fill: c.color, filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.25))" }} />
              <span style={{ marginLeft: 12, marginTop: -2, display: "inline-block", background: c.color, color: "#fff", fontSize: 11, fontWeight: 600, padding: "2px 7px", borderRadius: 7, whiteSpace: "nowrap", boxShadow: "0 4px 10px -4px rgba(0,0,0,0.4)" }}>
                {c.name}
              </span>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
