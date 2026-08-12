/** Tier medal artwork — pure SVG so it stays crisp at any resolution. */
const TIERS: Record<string, { from: string; to: string; ring: string; label: string }> = {
  bronze:   { from: "#F0B27A", to: "#B4692B", ring: "#8A4B1B", label: "Bronze" },
  silver:   { from: "#EDF2F7", to: "#A3B1C2", ring: "#7C8A9A", label: "Silver" },
  gold:     { from: "#FDE68A", to: "#E0A21B", ring: "#B37A0B", label: "Gold" },
  platinum: { from: "#E6F4FF", to: "#9BC7E8", ring: "#6E9CBE", label: "Platinum" },
  diamond:  { from: "#D9F0FF", to: "#7CA8FF", ring: "#4F6BE8", label: "Diamond" },
};

export function tierLabel(tier: string) {
  return TIERS[tier]?.label ?? "Badge";
}

export function BadgeMedal({
  tier,
  size = 72,
  locked = false,
}: {
  tier: string;
  size?: number;
  locked?: boolean;
}) {
  const t = TIERS[tier] ?? TIERS.bronze;
  const id = `medal-${tier}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden
      style={{
        filter: locked ? "grayscale(1)" : `drop-shadow(0 6px 14px ${t.ring}44)`,
        opacity: locked ? 0.45 : 1,
        transition: "filter 300ms, opacity 300ms",
      }}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={t.from} />
          <stop offset="100%" stopColor={t.to} />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="42" fill={`url(#${id})`} stroke={t.ring} strokeWidth="3" />
      <circle cx="50" cy="50" r="32" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
      <path
        d="M50 28l6.6 13.7 15.1 2.1-11 10.5 2.7 15L50 62.2 36.6 69.3l2.7-15-11-10.5 15.1-2.1z"
        fill="rgba(255,255,255,0.9)"
      />
    </svg>
  );
}
