import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * AgentOrb — the living 3D presence of the Superagent.
 *
 * A CSS-3D + framer-motion sphere (chosen over WebGL so many mini-orbs can render
 * in the sidebar without leaking GL contexts, and so it stays smooth on mobile).
 *
 * State is DERIVED FROM REAL AGENT ACTIVITY, never scripted:
 *  - idle       → no activity, slow Y rotation (~20s/turn), soft indigo glow
 *  - listening  → user is typing; surface ripples inward, loosely per-keystroke
 *  - thinking   → status "submitted"/reasoning; faster spin, swirling points,
 *                 sonar ping ring every ~1.2s
 *  - working    → a real tool step is executing; colour shifts to amber-gold and
 *                 `activeSteps` orbiting particles appear (1 per parallel step)
 *  - success    → a step completed OK; a green ring flashes outward (~250ms)
 *  - error      → a step failed; a red ring flashes outward (~250ms)
 *
 * Performance: a single rAF ticker drives rotation, capped particle count, and
 * pauses automatically when the tab/document is hidden to save battery.
 */
export type OrbState =
  | "idle"
  | "listening"
  | "thinking"
  | "working"
  | "success"
  | "error";

const PALETTE: Record<
  OrbState,
  { a: string; b: string; c: string; glow: string }
> = {
  idle: { a: "#a5b4fc", b: "#6366f1", c: "#4338ca", glow: "rgba(129,140,248,0.55)" },
  listening: { a: "#a5b4fc", b: "#6366f1", c: "#4338ca", glow: "rgba(129,140,248,0.7)" },
  thinking: { a: "#c4b5fd", b: "#7c3aed", c: "#5b21b6", glow: "rgba(139,92,246,0.7)" },
  working: { a: "#fcd34d", b: "#f59e0b", c: "#b45309", glow: "rgba(245,158,11,0.65)" },
  success: { a: "#86efac", b: "#22c55e", c: "#15803d", glow: "rgba(34,197,94,0.6)" },
  error: { a: "#fca5a5", b: "#ef4444", c: "#b91c1c", glow: "rgba(239,68,68,0.6)" },
};

const MAX_PARTICLES = 6;

export function AgentOrb({
  size = 44,
  state = "idle",
  activeSteps = 0,
  keystrokeSignal = 0,
  className,
}: {
  size?: number;
  state?: OrbState;
  /** number of tool steps currently executing → orbiting particle count */
  activeSteps?: number;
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

  // Success / error flash ring is a transient overlay driven by state changes.
  const [flash, setFlash] = useState<null | "success" | "error">(null);
  const prevState = useRef(state);
  useEffect(() => {
    if (
      (state === "success" || state === "error") &&
      prevState.current !== state
    ) {
      setFlash(state);
      const t = setTimeout(() => setFlash(null), 260);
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
        // degrees/sec: idle ~18 (≈20s/turn), thinking/working spin a bit faster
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

  const p = PALETTE[state] ?? PALETTE.idle;
  const particleCount = Math.min(MAX_PARTICLES, Math.max(0, activeSteps));
  const particles = Array.from({ length: particleCount });
  const orbit = size * 0.62;

  return (
    <div
      className={cn("relative shrink-0", className)}
      style={{ width: size, height: size, perspective: size * 4 }}
      aria-hidden="true"
    >
      {/* Breathing / thinking glow */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{ background: `radial-gradient(circle, ${p.glow}, rgba(0,0,0,0) 70%)` }}
        animate={{
          scale: state === "thinking" ? [0.9, 1.3, 0.9] : [0.9, 1.15, 0.9],
          opacity: [0.45, 0.85, 0.45],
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
            animate={{ scale: 1.6, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeOut" }}
          />
        )}
      </AnimatePresence>

      {/* Success / error flash ring */}
      <AnimatePresence>
        {flash && (
          <motion.div
            key={flash}
            className="absolute inset-0 rounded-full border-2"
            style={{ borderColor: flash === "success" ? "#22c55e" : "#ef4444" }}
            initial={{ scale: 0.8, opacity: 0.9 }}
            animate={{ scale: 1.7, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.26, ease: "easeOut" }}
          />
        )}
      </AnimatePresence>

      {/* The sphere itself — CSS 3D rotation on the Y axis */}
      <div
        className="absolute inset-0 rounded-full"
        style={{
          transform: `rotateY(${rotation}deg) rotateX(12deg)`,
          transformStyle: "preserve-3d",
          background: `radial-gradient(circle at 32% 28%, ${p.a} 0%, ${p.b} 48%, ${p.c} 100%)`,
          boxShadow: `inset ${size * 0.14}px ${size * 0.14}px ${size * 0.28}px rgba(255,255,255,0.35), inset -${size * 0.14}px -${size * 0.14}px ${size * 0.3}px rgba(0,0,0,0.35)`,
          transition: "background 0.5s ease-out",
        }}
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
      </div>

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

      {/* Orbiting particles — one per real active step (working state) */}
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
              boxShadow: `0 0 ${size * 0.15}px ${p.b}`,
              zIndex: front ? 2 : 0,
            }}
          />
        );
      })}
    </div>
  );
}
