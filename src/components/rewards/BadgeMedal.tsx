import { useId, type CSSProperties } from "react";
import {
  BadgeCheck,
  Blocks,
  Crown,
  Diamond,
  Flame,
  Gem,
  Globe2,
  Layers3,
  Orbit,
  Rocket,
  Satellite,
  Sparkles,
  Sun,
  Telescope,
  Trophy,
  UserRound,
  Zap,
  type LucideIcon,
} from "lucide-react";
import "./medals.css";

const metals: Record<string, [string, string, string]> = {
  bronze: ["#ffe5cf", "#ff9f68", "#832e19"],
  silver: ["#f6ffff", "#98ccdc", "#285577"],
  gold: ["#fffbc9", "#f7cb51", "#a35613"],
  platinum: ["#cafff0", "#4de4bd", "#076567"],
  diamond: ["#e3ddff", "#9a91ff", "#4824ad"],
  owner: ["#ffddf7", "#fd86b4", "#922269"],
};
const emblems: Record<string, LucideIcon> = {
  warp_owner: Crown,
  verified_creator: BadgeCheck,
  first_build: Rocket,
  prolific_builder: Layers3,
  marathon_coder: Trophy,
  streak_30: Flame,
  perfectionist: Gem,
  founder_tier: Diamond,
  calling_card: UserRound,
  studio_trio: Blocks,
  first_light: Globe2,
  three_days: Zap,
  full_week: Sun,
  constellation: Telescope,
  ten_projects: Satellite,
  portfolio_live: Orbit,
};

export function tierLabel(tier: string) {
  return tier.charAt(0).toUpperCase() + tier.slice(1);
}

export function BadgeMedal({
  tier,
  badgeKey = "",
  size = 76,
  locked = false,
  animated = true,
}: {
  tier: string;
  badgeKey?: string;
  size?: number;
  locked?: boolean;
  animated?: boolean;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [light, mid, shade] = metals[tier] ?? metals.silver;
  const Icon = emblems[badgeKey] ?? (tier === "owner" ? Crown : Sparkles);
  const fill = (name: string) => "url(#" + id + name + ")";
  const shape = "M60 5 92 15 112 43 112 77 92 105 60 115 28 105 8 77 8 43 28 15Z";
  return (
    <span
      aria-hidden="true"
      className={
        "bw-medal" +
        (animated && !locked && size > 32 ? " medal-live" : "") +
        (locked ? " medal-locked" : "")
      }
      style={{ width: size, height: size, "--jewel": mid } as CSSProperties}
    >
      <svg viewBox="0 0 120 126" width="100%" height="100%">
        <defs>
          <linearGradient id={id + "rim"} x1="0" y1="0" x2=".65" y2="1">
            <stop stopColor={mid} />
            <stop offset=".2" stopColor={light} />
            <stop offset=".39" stopColor={mid} />
            <stop offset=".57" stopColor={shade} />
            <stop offset=".72" stopColor={mid} />
            <stop offset=".9" stopColor={light} />
            <stop offset="1" stopColor={shade} />
          </linearGradient>
          <radialGradient id={id + "core"} cx=".35" cy=".15" r=".87">
            <stop stopColor={mid} />
            <stop offset=".45" stopColor={shade} />
            <stop offset="1" stopColor="#0b1224" />
          </radialGradient>
          <linearGradient id={id + "shine"}>
            <stop stopColor="#fff" stopOpacity="0" />
            <stop offset=".6" stopColor="#fff" stopOpacity=".8" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={id + "clip"}>
            <path d={shape} />
          </clipPath>
        </defs>
        <path d={shape} fill={shade} stroke={shade} strokeWidth="3" transform="translate(0 6)" />
        <path d={shape} fill={fill("rim")} stroke={light} strokeWidth="1.5" />
        <g clipPath={fill("clip")}>
          {Array.from({ length: 10 }, (_, i) => (
            <path
              key={i}
              d="M60 60 60 5 92 15Z"
              fill={i % 2 ? light : shade}
              fillOpacity=".32"
              transform={"rotate(" + i * 36 + " 60 60)"}
            />
          ))}
          <circle cx="60" cy="60" r="44" fill="#131a26" stroke={fill("rim")} strokeWidth="3" />
          <circle cx="60" cy="60" r="40" stroke={mid} strokeWidth="1.4" fill={fill("core")} />
          <circle
            cx="60"
            cy="60"
            r="35"
            fill="none"
            stroke={light}
            strokeOpacity=".6"
            strokeDasharray="1 4"
          />
          <Icon
            x={37}
            y={40}
            width={46}
            height={46}
            strokeWidth={2.55}
            color="#061228"
            opacity=".65"
          />
          <Icon x={37} y={37} width={46} height={46} strokeWidth={2.3} color={light} />
          <path d="M19 58Q40 3 99 41L22 75Z" fill="white" opacity=".1" />
          {animated && !locked && size > 32 && (
            <rect className="medal-glint" x="-65" width="44" height="120" fill={fill("shine")} />
          )}
        </g>
      </svg>
    </span>
  );
}

export function OwnerCrest({
  size = 22,
  title = "Black Whole Owner",
}: {
  size?: number;
  title?: string;
}) {
  return (
    <span title={title} className="inline-flex shrink-0 items-center justify-center align-middle">
      <BadgeMedal tier="owner" size={size} />
    </span>
  );
}
