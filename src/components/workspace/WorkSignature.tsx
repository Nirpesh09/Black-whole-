import "./work-signature.css";

type Props = { kind: string; eventId: string; concurrency: number };

// Only the numeric seed affects geometry. Raw event IDs, prompts and paths
// never become SVG markup, selectors, styles, URLs or accessible labels.
function seedOf(id: string) {
  let value = 17;
  for (const c of id.slice(0, 128)) value = (value * 31 + c.charCodeAt(0)) % 65521;
  return value;
}

function strokes(kind: string, seed: number, n: number): string[] {
  const tilt = (seed % 7) - 3;
  switch (kind) {
    case "write":
    case "files":
    case "command":
      return Array.from({ length: kind === "command" ? 2 : 3 + Math.min(2, n - 1) }, (_, i) => {
        const y = kind === "command" ? 14 + i * 12 : 8 + i * (24 / (2 + Math.min(2, n - 1)));
        return kind === "command" && !i
          ? "M6 9 L14 15 L6 21"
          : `M${i % 2 ? 11 : 6} ${y} H${26 + ((seed + i * 7) % 10)}`;
      });
    case "trace":
    case "plan":
    case "verify":
      return Array.from({ length: kind === "verify" ? 3 : Math.min(4, 2 + n) }, (_, i) => {
        const y = 7 + (i * 26) / (kind === "verify" ? 2 : Math.min(3, 1 + n));
        const x = 16 + ((seed + i * 5) % 9);
        return `M4 20 C${x} 20 12 ${y} ${x} ${y} S26 20 36 20`;
      });
    case "search":
    case "read":
    case "image":
      return [
        `M4 20 Q20 ${-4 + tilt} 36 20 Q20 ${44 - tilt} 4 20Z`,
        `M20 14 a6 6 0 1 1 -0.1 0Z`,
        "M20 8 V32",
      ];
    case "deploy":
    case "build":
      return [6, 15, 24].map((y) => `M6 ${y + 8} L${20 + tilt} ${y} L34 ${y + 8}`);
    case "skill":
    case "memory":
      return [6, 11, 16].map(
        (r) => `M${20 - r} 20 a${r} ${r} 0 1 1 ${2 * r} 0 a${r} ${r} 0 1 1 ${-2 * r} 0`,
      );
    case "retry":
      return ["M33 20 A13 13 0 1 1 20 7 L24 7", "M19 2 L24 7 L19 12", "M26 20 A6 6 0 1 1 20 14"];
    default:
      return Array.from({ length: 4 }, (_, i) => {
        const a = 7 + ((seed + i * 4) % 11);
        return `M3 20 C9 ${20 - a} 13 ${20 - a} 20 20 S31 ${20 + a} 37 20`;
      });
  }
}

export function WorkSignature({ kind, eventId, concurrency }: Props) {
  const seed = seedOf(eventId);
  const n = Math.min(5, Math.max(1, concurrency));
  const paths = strokes(kind, seed, n);
  const duration = 1.8 + (seed % 6) * 0.1 - n * 0.08;
  return (
    <span className="bw-work" data-motion={kind} aria-hidden="true">
      <svg
        key={kind + "-" + seed}
        viewBox="0 0 40 40"
        width="38"
        height="38"
        stroke="currentColor"
        strokeWidth="1.9"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
      >
        {paths.map((d, i) => (
          <g
            key={i}
            transform={
              ["think", "work"].includes(kind) ? `rotate(${i * 30 - 45} 20 20)` : undefined
            }
          >
            <path d={d} opacity=".28" />
            <path
              className="bw-work-flow"
              d={d}
              pathLength={100}
              style={{
                animationDuration: duration + "s",
                animationDelay: (-duration * i) / paths.length + "s",
              }}
            />
          </g>
        ))}
        {["trace", "verify", "plan"].includes(kind) &&
          [4, 36].map((x) => (
            <circle key={x} cx={x} cy={20} r="2.6" fill="currentColor" stroke="none" />
          ))}
        {["think", "skill", "memory", "search", "read", "work"].includes(kind) && (
          <circle
            className="bw-work-core"
            cx="20"
            cy="20"
            r="2.8"
            fill="currentColor"
            stroke="none"
          />
        )}
      </svg>
    </span>
  );
}
