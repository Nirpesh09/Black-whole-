import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";

export type FaceState = "idle" | "listening" | "thinking" | "speaking" | "working";

/**
 * Superagent's face — a living presence that blinks, looks around while it
 * thinks and speaks while it streams. State comes from the real chat status,
 * so what you see is what the agent is actually doing.
 */
export function AgentFace({
  state = "idle",
  size = 120,
  label,
}: {
  state?: FaceState;
  size?: number;
  label?: string;
}) {
  const [blink, setBlink] = useState(false);
  const [gaze, setGaze] = useState(0);

  // Natural, irregular blinking.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          setBlink(true);
          setTimeout(() => setBlink(false), 130);
          schedule();
        },
        1600 + Math.random() * 3200,
      );
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);

  // While thinking, the eyes actually move — searching.
  useEffect(() => {
    if (state !== "thinking" && state !== "working") {
      setGaze(0);
      return;
    }
    const iv = setInterval(() => setGaze(Math.round((Math.random() * 2 - 1) * 4)), 700);
    return () => clearInterval(iv);
  }, [state]);

  const tone = useMemo(() => {
    switch (state) {
      case "listening":
        return { ring: "#2563EB", glow: "rgba(37,99,235,0.28)" };
      case "thinking":
        return { ring: "#7C3AED", glow: "rgba(124,58,237,0.28)" };
      case "working":
        return { ring: "#A96812", glow: "rgba(169,104,18,0.28)" };
      case "speaking":
        return { ring: "#16845B", glow: "rgba(22,132,91,0.28)" };
      default:
        return { ring: "#94A3B8", glow: "rgba(148,163,184,0.22)" };
    }
  }, [state]);

  const eyeHeight = blink ? 1.5 : state === "listening" ? 13 : 10;
  const mouth =
    state === "speaking"
      ? "M 38 66 Q 50 78 62 66"
      : state === "thinking"
        ? "M 40 70 Q 50 68 60 70"
        : state === "working"
          ? "M 40 70 L 60 70"
          : "M 40 68 Q 50 74 60 68";

  return (
    <div className="flex flex-col items-center gap-2">
      <motion.div
        animate={{
          scale: state === "idle" ? [1, 1.02, 1] : [1, 1.05, 1],
          boxShadow: [
            `0 0 0 0 ${tone.glow}`,
            `0 0 0 ${state === "idle" ? 10 : 18}px rgba(0,0,0,0)`,
          ],
        }}
        transition={{
          duration: state === "idle" ? 3.4 : 1.6,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        style={{ width: size, height: size, borderRadius: "50%" }}
        className="grid place-items-center bg-card"
      >
        <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="46" fill="var(--color-card, #fff)" stroke={tone.ring} strokeWidth="2.5" />
          <motion.g animate={{ x: gaze }} transition={{ type: "spring", stiffness: 120, damping: 14 }}>
            <motion.rect
              x="30"
              y={44 - eyeHeight / 2}
              rx={eyeHeight / 2}
              width="11"
              height={eyeHeight}
              fill={tone.ring}
              animate={{ height: eyeHeight, y: 44 - eyeHeight / 2 }}
              transition={{ duration: 0.08 }}
            />
            <motion.rect
              x="59"
              y={44 - eyeHeight / 2}
              rx={eyeHeight / 2}
              width="11"
              height={eyeHeight}
              fill={tone.ring}
              animate={{ height: eyeHeight, y: 44 - eyeHeight / 2 }}
              transition={{ duration: 0.08 }}
            />
          </motion.g>
          <motion.path
            d={mouth}
            stroke={tone.ring}
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
            animate={state === "speaking" ? { d: [mouth, "M 38 66 Q 50 70 62 66", mouth] } : {}}
            transition={{ duration: 0.5, repeat: state === "speaking" ? Infinity : 0 }}
          />
        </svg>
      </motion.div>
      <span className="text-xs font-medium capitalize text-muted-foreground">
        {label ?? (state === "idle" ? "Ready" : state)}
      </span>
    </div>
  );
}
