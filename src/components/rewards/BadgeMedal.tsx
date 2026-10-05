/**
 * Premium animated badge artwork — pure SVG + CSS so it stays crisp at 4K.
 * Every tier has its own metal, ring engraving and light sweep. The `owner`
 * tier is the one-of-a-kind Black Whole badge shown before the owner's name.
 */
const TIERS: Record<
  string,
  { from: string; to: string; ring: string; glow: string; label: string }
> = {
  bronze: { from: "#F6C79A", to: "#B4692B", ring: "#8A4B1B", glow: "#E08A3C", label: "Bronze" },
  silver: { from: "#FFFFFF", to: "#A3B1C2", ring: "#7C8A9A", glow: "#B9C6D6", label: "Silver" },
  gold: { from: "#FFF0B8", to: "#E0A21B", ring: "#B37A0B", glow: "#FFC53D", label: "Gold" },
  platinum: { from: "#F4FBFF", to: "#9BC7E8", ring: "#6E9CBE", glow: "#8FD3FF", label: "Platinum" },
  diamond: { from: "#EAF7FF", to: "#7CA8FF", ring: "#4F6BE8", glow: "#8AB6FF", label: "Diamond" },
  owner: { from: "#C7D2FE", to: "#4F46E5", ring: "#3730A3", glow: "#818CF8", label: "Owner" },
};

export function tierLabel(tier: string) {
  return TIERS[tier]?.label ?? "Badge";
}

export function BadgeMedal({
  tier,
  size = 72,
  locked = false,
  animated = true,
}: {
  tier: string;
  size?: number;
  locked?: boolean;
  animated?: boolean;
}) {
  const t = TIERS[tier] ?? TIERS.bronze;
  const uid = `medal-${tier}`;
  const live = animated && !locked;

  return (
    <span
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      {live && (
        <span
          aria-hidden
          className="absolute inset-0 rounded-full"
          style={{
            background: `radial-gradient(circle, ${t.glow}55 0%, transparent 68%)`,
            animation: "badge-breathe 3.2s ease-in-out infinite",
          }}
        />
      )}
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        aria-hidden
        className="relative"
        style={{
          filter: locked ? "grayscale(1)" : `drop-shadow(0 6px 16px ${t.ring}55)`,
          opacity: locked ? 0.4 : 1,
          transition: "filter 300ms, opacity 300ms",
        }}
      >
        <defs>
          <linearGradient id={`${uid}-face`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={t.from} />
            <stop offset="55%" stopColor={t.to} />
            <stop offset="100%" stopColor={t.ring} />
          </linearGradient>
          <linearGradient id={`${uid}-sweep`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fff" stopOpacity="0" />
            <stop offset="50%" stopColor="#fff" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`${uid}-clip`}>
            <circle cx="50" cy="50" r="42" />
          </clipPath>
        </defs>

        {/* outer engraved ring */}
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke={t.ring}
          strokeOpacity="0.35"
          strokeWidth="1.5"
          strokeDasharray="3 5"
          style={live ? { transformOrigin: "50% 50%", animation: "badge-spin 14s linear infinite" } : undefined}
        />

        <circle cx="50" cy="50" r="42" fill={`url(#${uid}-face)`} stroke={t.ring} strokeWidth="3" />
        <circle cx="50" cy="50" r="33" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />

        {tier === "owner" ? (
          /* Black Whole mark — a folded W in light */
          <path
            d="M28 38l9 26 8-18 8 18 9-26"
            fill="none"
            stroke="#fff"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M50 28l6.6 13.7 15.1 2.1-11 10.5 2.7 15L50 62.2 36.6 69.3l2.7-15-11-10.5 15.1-2.1z"
            fill="rgba(255,255,255,0.92)"
          />
        )}

        {/* light sweep */}
        {live && (
          <g clipPath={`url(#${uid}-clip)`}>
            <rect
              x="-60"
              y="0"
              width="42"
              height="100"
              fill={`url(#${uid}-sweep)`}
              transform="skewX(-18)"
              style={{ animation: "badge-sweep 3.6s ease-in-out infinite" }}
            />
          </g>
        )}
      </svg>

      <style>{`
        @keyframes badge-spin { to { transform: rotate(360deg); } }
        @keyframes badge-sweep { 0% { transform: translateX(0) skewX(-18deg); } 60%,100% { transform: translateX(190px) skewX(-18deg); } }
        @keyframes badge-breathe { 0%,100% { opacity:.45; transform: scale(.94);} 50% { opacity:.9; transform: scale(1.06);} }
      `}</style>
    </span>
  );
}

/** Compact animated Black Whole crest rendered before the owner's display name. */
export function OwnerCrest({ size = 22, title = "Black Whole Owner" }: { size?: number; title?: string }) {
  return (
    <span
      title={title}
      className="inline-flex shrink-0 items-center justify-center align-middle"
      style={{ width: size, height: size }}
    >
      <BadgeMedal tier="owner" size={size} />
    </span>
  );
}
