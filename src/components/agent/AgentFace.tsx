import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

export type FaceState = "idle" | "listening" | "thinking" | "speaking" | "working";

/**
 * Superagent's face — an animated cybernetic AI presence.
 * Features an orbital telemetry ring, digital expressive eyes,
 * scanning visor sweep, and audio-reactive voice frequency waves.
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

  // Natural organic blinking
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          setBlink(true);
          setTimeout(() => setBlink(false), 140);
          schedule();
        },
        2000 + Math.random() * 3000,
      );
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);

  // Saccadic gaze movement while thinking or working
  useEffect(() => {
    if (state !== "thinking" && state !== "working") {
      setGaze(0);
      return;
    }
    const iv = setInterval(() => {
      setGaze(Math.round((Math.random() * 2 - 1) * 5));
    }, 650);
    return () => clearInterval(iv);
  }, [state]);

  const tone = useMemo(() => {
    switch (state) {
      case "listening":
        return {
          core: "#38bdf8",
          ring: "#0284c7",
          glow: "rgba(56,189,248,0.45)",
          halo: "rgba(14,165,233,0.18)",
          label: "Listening...",
          badgeBg: "rgba(56,189,248,0.1)",
          badgeBorder: "rgba(56,189,248,0.3)",
          badgeText: "#38bdf8",
        };
      case "thinking":
        return {
          core: "#c084fc",
          ring: "#9333ea",
          glow: "rgba(192,132,252,0.45)",
          halo: "rgba(147,51,234,0.18)",
          label: "Synthesizing...",
          badgeBg: "rgba(192,132,252,0.1)",
          badgeBorder: "rgba(192,132,252,0.3)",
          badgeText: "#c084fc",
        };
      case "working":
        return {
          core: "#fbbf24",
          ring: "#d97706",
          glow: "rgba(251,191,36,0.45)",
          halo: "rgba(217,119,6,0.18)",
          label: "Executing...",
          badgeBg: "rgba(251,191,36,0.1)",
          badgeBorder: "rgba(251,191,36,0.3)",
          badgeText: "#fbbf24",
        };
      case "speaking":
        return {
          core: "#34d399",
          ring: "#059669",
          glow: "rgba(52,211,153,0.48)",
          halo: "rgba(16,185,129,0.22)",
          label: "Streaming...",
          badgeBg: "rgba(52,211,153,0.1)",
          badgeBorder: "rgba(52,211,153,0.3)",
          badgeText: "#34d399",
        };
      default:
        return {
          core: "#38d9f5",
          ring: "#0284c7",
          glow: "rgba(56,217,245,0.35)",
          halo: "rgba(56,217,245,0.12)",
          label: "Standby",
          badgeBg: "rgba(56,217,245,0.08)",
          badgeBorder: "rgba(56,217,245,0.22)",
          badgeText: "#38d9f5",
        };
    }
  }, [state]);

  const eyeHeight = blink ? 2 : state === "listening" ? 14 : state === "thinking" ? 8 : 11;
  const isCompact = size <= 48;

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      <div
        className="relative grid place-items-center"
        style={{ width: size, height: size }}
      >
        {/* Ambient Halo Glow */}
        <motion.div
          className="absolute inset-0 rounded-full pointer-events-none"
          animate={{
            boxShadow: [
              `0 0 ${size * 0.15}px ${size * 0.05}px ${tone.glow}`,
              `0 0 ${size * 0.3}px ${size * 0.12}px ${tone.glow}`,
              `0 0 ${size * 0.15}px ${size * 0.05}px ${tone.glow}`,
            ],
            scale: state === "idle" ? [1, 1.02, 1] : [1, 1.06, 1],
          }}
          transition={{
            duration: state === "idle" ? 3.6 : 1.8,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />

        {/* Outer Rotating HUD Aperture Ticks (rendered only when size > 48) */}
        {!isCompact && (
          <motion.svg
            width={size * 1.15}
            height={size * 1.15}
            viewBox="0 0 120 120"
            className="absolute pointer-events-none"
            animate={{ rotate: 360 }}
            transition={{
              duration: state === "thinking" ? 12 : state === "working" ? 16 : 38,
              repeat: Infinity,
              ease: "linear",
            }}
          >
            <circle
              cx="60"
              cy="60"
              r="54"
              fill="none"
              stroke={tone.ring}
              strokeWidth="1.2"
              strokeDasharray="4 8 1 8 8 8"
              strokeOpacity="0.45"
            />
            <circle
              cx="60"
              cy="60"
              r="57"
              fill="none"
              stroke={tone.core}
              strokeWidth="0.8"
              strokeDasharray="2 16"
              strokeOpacity="0.6"
            />
          </motion.svg>
        )}

        {/* Visor Container */}
        <div
          className="relative overflow-hidden rounded-full border bg-[#080d14] shadow-2xl flex items-center justify-center"
          style={{
            width: size,
            height: size,
            borderColor: tone.ring,
          }}
        >
          {/* Subtle Radial Grid / Visor Mesh */}
          <div
            className="absolute inset-0 pointer-events-none opacity-40"
            style={{
              background: `radial-gradient(circle at 50% 40%, ${tone.halo} 0%, rgba(8,13,20,0.92) 80%)`,
            }}
          />

          {/* Visor Scanline Sweep (while active) */}
          {(state === "thinking" || state === "working" || state === "speaking") && (
            <motion.div
              className="absolute inset-x-0 h-1 pointer-events-none"
              style={{
                background: `linear-gradient(90deg, transparent, ${tone.core}, transparent)`,
                boxShadow: `0 0 8px ${tone.core}`,
              }}
              animate={{ y: [-size / 2, size / 2] }}
              transition={{
                duration: state === "thinking" ? 1.4 : 2,
                repeat: Infinity,
                ease: "linear",
              }}
            />
          )}

          {/* Face Vector Graphics */}
          <svg
            width={size}
            height={size}
            viewBox="0 0 100 100"
            className="relative z-10"
            aria-hidden
          >
            {/* Eyes Group with Gaze Physics */}
            <motion.g
              animate={{ x: gaze }}
              transition={{ type: "spring", stiffness: 140, damping: 12 }}
            >
              {/* Left Eye */}
              <motion.rect
                x="28"
                y={46 - eyeHeight / 2}
                rx={Math.min(eyeHeight / 2, 4)}
                width="14"
                height={eyeHeight}
                fill={tone.core}
                style={{
                  filter: `drop-shadow(0 0 4px ${tone.core})`,
                }}
              />
              {/* Right Eye */}
              <motion.rect
                x="58"
                y={46 - eyeHeight / 2}
                rx={Math.min(eyeHeight / 2, 4)}
                width="14"
                height={eyeHeight}
                fill={tone.core}
                style={{
                  filter: `drop-shadow(0 0 4px ${tone.core})`,
                }}
              />
            </motion.g>

            {/* Speaking Audio Frequency Equalizer Waves */}
            {state === "speaking" ? (
              <g transform="translate(32, 68)">
                {[0, 1, 2, 3, 4].map((i) => (
                  <motion.rect
                    key={i}
                    x={i * 8}
                    y="-6"
                    width="4"
                    height="12"
                    rx="2"
                    fill={tone.core}
                    style={{
                      filter: `drop-shadow(0 0 3px ${tone.core})`,
                      originY: "6px",
                    }}
                    animate={{
                      scaleY: [0.3, 1.4, 0.4, 1.2, 0.5],
                    }}
                    transition={{
                      duration: 0.6 + i * 0.1,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                  />
                ))}
              </g>
            ) : state === "thinking" ? (
              /* Thinking Scanning Reticle */
              <motion.line
                x1="36"
                y1="70"
                x2="64"
                y2="70"
                stroke={tone.core}
                strokeWidth="2.5"
                strokeLinecap="round"
                animate={{ opacity: [0.4, 1, 0.4], scaleX: [0.8, 1.1, 0.8] }}
                style={{ originX: "50px" }}
                transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
              />
            ) : state === "working" ? (
              /* Working Progress Bar */
              <motion.g>
                <line
                  x1="34"
                  y1="70"
                  x2="66"
                  y2="70"
                  stroke={tone.ring}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeOpacity="0.4"
                />
                <motion.line
                  x1="34"
                  y1="70"
                  x2="50"
                  y2="70"
                  stroke={tone.core}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  animate={{ x1: [34, 52, 34], x2: [48, 66, 48] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                />
              </motion.g>
            ) : (
              /* Idle Subtle Smile Arc */
              <path
                d="M 38 68 Q 50 74 62 68"
                stroke={tone.core}
                strokeWidth="2.5"
                strokeLinecap="round"
                fill="none"
                style={{ filter: `drop-shadow(0 0 3px ${tone.core})` }}
              />
            )}
          </svg>
        </div>
      </div>

      {/* Cyber Telemetry Status Badge */}
      {!isCompact && (
        <motion.div
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium"
          style={{
            backgroundColor: tone.badgeBg,
            borderColor: tone.badgeBorder,
            borderWidth: "1px",
            color: tone.badgeText,
          }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full animate-ping"
            style={{ backgroundColor: tone.core }}
          />
          <span>{label ?? tone.label}</span>
        </motion.div>
      )}
    </div>
  );
}
