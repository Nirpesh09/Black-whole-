import { useEffect, useState } from "react";
import { Check, AlertTriangle } from "lucide-react";

/**
 * AgentCore — the singularity at the center of the agent experience.
 *
 * A breathing core wrapped in two conic light rings spinning in opposite
 * directions, with an orbiting spark on the outer ring. Every layer is
 * pure CSS driven from the shared FX keyframes, colored by the live
 * phase hue, and frozen for prefers-reduced-motion users.
 *
 * state:
 *  - "idle"    calm, slow breathing, dim rings
 *  - "running" fast breathe, both rings spinning, spark orbiting
 *  - "done"    settles into a success check, glow fades out
 *  - "error"   warning triangle, red hue
 */
export function AgentCore({
  state = "idle",
  hue = "rgba(94, 234, 212, 0.9)",
  size = 96,
  label,
  className = "",
}: {
  state?: "idle" | "running" | "done" | "error";
  hue?: string;
  size?: number;
  label?: string;
  className?: string;
}) {
  const fast = state === "running";
  const ring = size * 0.5 - 2;
  const core = size * 0.26;
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (state === "done") {
      const t = setTimeout(() => setDone(true), 260);
      return () => clearTimeout(t);
    }
    setDone(false);
  }, [state]);

  return (
    <div
      className={`relative flex flex-col items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Agent ${state}`}
    >
      <div className="relative" style={{ width: size, height: size }}>
        {/* outer aura */}
        <div
          aria-hidden
          className="fx-core-el absolute inset-0 rounded-full"
          style={{
            background: `radial-gradient(closest-side, ${hue}55, transparent 72%)`,
            filter: "blur(6px)",
            animation: `fx-core-breathe ${fast ? 1.7 : 3.6}s ease-in-out infinite`,
          }}
        />
        {/* outer ring */}
        <div
          aria-hidden
          className="fx-ring-el absolute inset-0 rounded-full"
          style={{
            background: `conic-gradient(from var(--fx-angle), transparent 0deg, ${hue} 80deg, transparent 160deg, transparent 250deg, ${hue}88 320deg, transparent 360deg)`,
            mask: `radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1.5px))`,
            WebkitMask: `radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1.5px))`,
            animation: `fx-ring-spin ${fast ? 3.4 : 9}s linear infinite`,
          }}
        />
        {/* inner ring, opposite direction */}
        <div
          aria-hidden
          className="fx-ring-el absolute rounded-full"
          style={{
            inset: size * 0.14,
            background: `conic-gradient(from var(--fx-angle), transparent 0deg, ${hue}aa 60deg, transparent 140deg, transparent 300deg, ${hue}55 340deg, transparent 360deg)`,
            mask: `radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1px))`,
            WebkitMask: `radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1px))`,
            animation: `fx-ring-spin-rev ${fast ? 2.1 : 7}s linear infinite`,
          }}
        />
        {/* orbiting spark on the outer ring */}
        {fast && (
          <span
            aria-hidden
            className="fx-spark-el absolute left-1/2 top-1/2 block rounded-full"
            style={{
              width: Math.max(4, size * 0.05),
              height: Math.max(4, size * 0.05),
              marginLeft: -Math.max(4, size * 0.05) / 2,
              marginTop: -Math.max(4, size * 0.05) / 2,
              background: hue,
              boxShadow: `0 0 10px ${hue}, 0 0 22px ${hue}88`,
              "--fx-r": `${ring}px`,
              animation: "fx-spark 2.8s linear infinite",
            } as React.CSSProperties}
          />
        )}
        {/* core */}
        <div className="absolute inset-0 grid place-items-center">
          {state === "error" ? (
            <AlertTriangle className="text-destructive" style={{ width: core, height: core }} />
          ) : done ? (
            <Check className="text-success" style={{ width: core, height: core }} />
          ) : (
            <span
              aria-hidden
              className="fx-core-el block rounded-full"
              style={{
                width: core,
                height: core,
                background: `radial-gradient(circle at 32% 30%, #fff, ${hue} 52%, ${hue}44 100%)`,
                boxShadow: `0 0 ${size * 0.22}px ${hue}99, inset 0 0 ${core * 0.3}px #fff6`,
                animation: `fx-core-breathe ${fast ? 1.4 : 3.2}s ease-in-out infinite`,
              }}
            />
          )}
        </div>
      </div>
      {label && (
        <span
          className="absolute -bottom-1 left-1/2 w-max -translate-x-1/2 translate-y-full text-[11px] font-medium tracking-wide"
          style={{ color: hue }}
        >
          {label}
        </span>
      )}
    </div>
  );
}
