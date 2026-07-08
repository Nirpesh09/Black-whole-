import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { KIND_COLOR, type StepKind } from "./ExecutionLog";

/**
 * AgentOrb — the living 3D presence of the Superagent.
 *
 * A CSS-3D + framer-motion sphere (chosen over WebGL so many mini-orbs can render
 * in the sidebar without leaking GL contexts, and so it stays smooth on mobile).
 *
 * State is DERIVED FROM REAL AGENT ACTIVITY, never scripted:
 *  - idle       → no activity, slow Y rotation, soft indigo glow
 *  - listening  → user is typing; surface ripples inward, loosely per-keystroke
 *  - thinking   → status "submitted"/reasoning; faster spin, swirling points, sonar ping
 *  - working    → a real tool step is executing; colour shifts to match the
 *                 CURRENTLY-ACTIVE step kind (teal while searching, amber while
 *                 writing files, emerald while deploying, …) and `activeSteps`
 *                 orbiting particles appear (1 per parallel step)
 *  - success    → a step completed OK; a green particle burst radiates outward
 *  - error      → a step failed; a red ring flashes outward
 *
 * The working-state tint is driven by `activeKind`, which AgentChat derives from
 * the real running tool part in the SSE stream — never a scripted colour cycle.
 * Colour changes crossfade over 400ms (spring for motion, ease for colour).
 */
export type OrbState = "idle" | "listening" | "thinking" | "working" | "success" | "error";

type Palette = { a: string; b: string; c: string; glow: string };

const BASE_PALETTE: Record<OrbState, Palette> = {
  idle: { a: "#a5b4fc", b: "#6366f1", c: "#4338ca", glow: "rgba(129,140,248,0.55)" },
  listening: { a: "#a5b4fc", b: "#6366f1", c: "#4338ca", glow: "rgba(129,140,248,0.7)" },
  thinking: { a: "#c4b5fd", b: "#a855f7", c: "#6b21a8", glow: "rgba(168,85,247,0.72)" },
  working: { a: "#fcd34d", b: "#f59e0b", c: "#b45309", glow: "rgba(245,158,11,0.65)" },
  success: { a: "#86efac", b: "#22c55e", c: "#15803d", glow: "rgba(34,197,94,0.62)" },
  error: { a: "#fca5a5", b: "#f97316", c: "#ef4444", glow: "rgba(249,115,22,0.6)" },
};

function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}
function mix(hex: string, target: number, t: number) {
  const { r, g, b } = hexToRgb(hex);
  const m = (c: number) => Math.round(c + (target - c) * t);
  return `rgb(${m(r)}, ${m(g)}, ${m(b)})`;
}
function glowFrom(hex: string, a: number) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
/** Build a full 3-stop sphere palette from one saturated kind colour. */
function paletteFromColor(hex: string): Palette {
  return {
    a: mix(hex, 255, 0.55), // light highlight
    b: hex, // core
    c: mix(hex, 0, 0.35), // shadow
    glow: glowFrom(hex, 0.7),
  };
}

const MAX_PARTICLES = 6;

export function AgentOrb({
  size = 44,
  state = "idle",
  activeSteps = 0,
  activeKind = null,
  keystrokeSignal = 0,
  className,
}: {
  size?: number;
  state?: OrbState;
  /** number of tool steps currently executing → orbiting particle count */
  activeSteps?: number;
  /** the currently most-active real step kind → tints the orb while working */
  activeKind?: StepKind | null;
  /** increments on each keystroke while listening → drives the ripple */
  keystrokeSignal?: number;
  className?: string;
}) {
  const rotationRef = useRef(0);
  const [rotation, setRotation] = useState(0);
  const rafRef = useRef<number | null>(null);
  const pausedRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Success / error flash driven by state changes.
  const [flash, setFlash] = useState<null | "success" | "error">(null);
  const prevState = useRef(state);
  useEffect(() => {
    if ((state === "success" || state === "error") && prevState.current !== state) {
      setFlash(state);
      const t = setTimeout(() => setFlash(null), 620);
      return () => clearTimeout(t);
    }
    prevState.current = state;
  }, [state]);

  // Single rAF ticker for the whole orb — pauses when the tab is hidden.
  useEffect(() => {
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (!pausedRef.current) {
        const s = stateRef.current;
        const speed = s === "thinking" ? 55 : s === "working" ? 42 : 18;
        rotationRef.current = (rotationRef.current + (speed * dt) / 1000) % 360;
        setRotation(rotationRef.current);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    const onVis = () => {
      pausedRef.current = document.hidden;
      last = performance.now();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  // While working, tint the whole orb to the active step kind's colour.
  const p = useMemo<Palette>(() => {
    if (state === "working" && activeKind) return paletteFromColor(KIND_COLOR[activeKind]);
    return BASE_PALETTE[state] ?? BASE_PALETTE.idle;
  }, [state, activeKind]);

  const particleCount = Math.min(MAX_PARTICLES, Math.max(0, activeSteps));
  const particles = Array.from({ length: particleCount });
  const orbit = size * 0.62;
  const burst = Array.from({ length: 8 });

  return (
    <div
      className={cn("relative shrink-0", className)}
      style={{ width: size, height: size, perspective: size * 4 }}
      aria-hidden="true"
    >
      {/* Breathing / thinking glow — larger radius, colour crossfades 400ms */}
      <motion.div
        className="absolute rounded-full"
        style={{
          inset: -size * 0.28,
          background: `radial-gradient(circle, ${p.glow}, rgba(0,0,0,0) 68%)`,
          transition: "background 0.4s ease-out",
        }}
        animate={{
          scale: state === "thinking" ? [0.85, 1.35, 0.85] : [0.85, 1.18, 0.85],
          opacity: [0.4, 0.9, 0.4],
        }}
        transition={{
          duration: state === "thinking" ? 1.6 : 2.8,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />

      {/* Sonar ping — only while thinking */}
      <AnimatePresence>
        {state === "thinking" && (
          <motion.div
            key="ping"
            className="absolute inset-0 rounded-full border"
            style={{ borderColor: p.b }}
            initial={{ scale: 0.7, opacity: 0.7 }}
            animate={{ scale: 1.7, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeOut" }}
          />
        )}
      </AnimatePresence>

      {/* Error flash ring */}
      <AnimatePresence>
        {flash === "error" && (
          <motion.div
            key="err-ring"
            className="absolute inset-0 rounded-full border-2"
            style={{ borderColor: "#ef4444" }}
            initial={{ scale: 0.8, opacity: 0.95 }}
            animate={{ scale: 1.8, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
          />
        )}
      </AnimatePresence>

      {/* Success particle burst — saturated green particles radiating outward */}
      <AnimatePresence>
        {flash === "success" &&
          burst.map((_, i) => {
            const angle = (360 / burst.length) * i * (Math.PI / 180);
            const dist = size * 0.9;
            return (
              <motion.span
                key={`burst-${i}`}
                className="absolute left-1/2 top-1/2 rounded-full"
                style={{
                  width: size * 0.12,
                  height: size * 0.12,
                  marginLeft: -(size * 0.06),
                  marginTop: -(size * 0.06),
                  background: "#22c55e",
                  boxShadow: "0 0 6px #22c55e",
                }}
                initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                animate={{
                  x: Math.cos(angle) * dist,
                  y: Math.sin(angle) * dist,
                  opacity: 0,
                  scale: 0.3,
                }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.6, ease: "easeOut" }}
              />
            );
          })}
      </AnimatePresence>

      {/* The sphere itself — CSS 3D rotation, colour crossfades over 400ms */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{
          transform: `rotateY(${rotation}deg) rotateX(12deg)`,
          transformStyle: "preserve-3d",
          background: `radial-gradient(circle at 32% 28%, ${p.a} 0%, ${p.b} 48%, ${p.c} 100%)`,
          boxShadow: `inset ${size * 0.14}px ${size * 0.14}px ${size * 0.28}px rgba(255,255,255,0.35), inset -${size * 0.14}px -${size * 0.14}px ${size * 0.3}px rgba(0,0,0,0.35)`,
          transition: "background 0.4s ease-out",
        }}
        animate={{ scale: flash === "success" ? [1, 1.12, 1] : 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 14 }}
      >
        {/* Internal swirling light points (faster while thinking) */}
        <motion.div
          className="absolute inset-[18%] rounded-full"
          style={{
            background: `radial-gradient(circle at 60% 40%, rgba(255,255,255,0.9), rgba(255,255,255,0) 55%)`,
            filter: "blur(0.5px)",
          }}
          animate={{ rotate: 360 }}
          transition={{
            duration: state === "thinking" ? 2.2 : state === "working" ? 3 : 6,
            repeat: Infinity,
            ease: "linear",
          }}
        />
        {/* Specular highlight */}
        <div
          className="absolute rounded-full"
          style={{
            width: size * 0.24,
            height: size * 0.24,
            left: size * 0.24,
            top: size * 0.18,
            background: "radial-gradient(circle, rgba(255,255,255,0.95), rgba(255,255,255,0) 70%)",
          }}
        />
      </motion.div>

      {/* Listening ripple — a soft inward pulse re-triggered per keystroke */}
      <AnimatePresence>
        {state === "listening" && (
          <motion.div
            key={`ripple-${keystrokeSignal}`}
            className="absolute inset-0 rounded-full border"
            style={{ borderColor: p.a }}
            initial={{ scale: 1.35, opacity: 0.55 }}
            animate={{ scale: 0.85, opacity: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
          />
        )}
      </AnimatePresence>

      {/* Orbiting particles — one per real active step, tinted to the active kind */}
      {particles.map((_, i) => {
        const angle = (rotation * 1.8 + (360 / particleCount) * i) * (Math.PI / 180);
        const x = Math.cos(angle) * orbit;
        const y = Math.sin(angle) * (orbit * 0.42);
        const front = Math.sin(angle) > 0;
        return (
          <motion.div
            key={i}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: front ? 1 : 0.4 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
            className="absolute rounded-full"
            style={{
              width: size * 0.14,
              height: size * 0.14,
              left: "50%",
              top: "50%",
              marginLeft: -(size * 0.07),
              marginTop: -(size * 0.07),
              transform: `translate(${x}px, ${y}px)`,
              background: p.a,
              boxShadow: `0 0 ${size * 0.18}px ${p.b}`,
              transition: "background 0.4s ease-out, box-shadow 0.4s ease-out",
              zIndex: front ? 2 : 0,
            }}
          />
        );
      })}
    </div>
  );
}
