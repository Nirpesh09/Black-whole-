import { cn } from "@/lib/utils";
import { TICK_LABEL, type TickTier } from "@/lib/identity";

/**
 * Verification ticks, Telegram-style.
 *   owner       — gold badge, the platform owner
 *   super_admin — blue badge
 *   admin       — green badge
 * Rendered as an inline SVG so it stays crisp at 12px in a chat bubble and does
 * not depend on an icon font.
 */
const TIER_STYLE: Record<TickTier, { from: string; to: string; ring: string }> = {
  owner: { from: "#F6C445", to: "#E09B10", ring: "rgba(224,155,16,0.45)" },
  super_admin: { from: "#4C9AFF", to: "#1D6FE0", ring: "rgba(29,111,224,0.40)" },
  admin: { from: "#3ED598", to: "#12A05F", ring: "rgba(18,160,95,0.40)" },
};

export function VerifiedTick({
  tier,
  size = 14,
  className,
}: {
  tier: TickTier | null | undefined;
  size?: number;
  className?: string;
}) {
  if (!tier) return null;
  const style = TIER_STYLE[tier];
  const gradientId = `tick-${tier}`;
  return (
    <span
      title={TICK_LABEL[tier]}
      aria-label={TICK_LABEL[tier]}
      role="img"
      className={cn("inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={style.from} />
            <stop offset="100%" stopColor={style.to} />
          </linearGradient>
        </defs>
        <path
          d="M12 1.6l2.7 2.1 3.4-.4 1.1 3.2 2.9 1.9-1.2 3.2 1.2 3.2-2.9 1.9-1.1 3.2-3.4-.4L12 22.4l-2.7-2.1-3.4.4-1.1-3.2L1.9 15l1.2-3.2L1.9 8.6l2.9-1.9 1.1-3.2 3.4.4z"
          fill={`url(#${gradientId})`}
          stroke={style.ring}
          strokeWidth="0.8"
        />
        <path
          d="M8.2 12.2l2.5 2.5 5.1-5.4"
          fill="none"
          stroke="#fff"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
