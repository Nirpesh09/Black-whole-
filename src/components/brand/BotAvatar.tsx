// BotAvatar — Libraries.dev-style bot avatar, drawn as plain SVG (no new
// dependency, no native modules, so it runs on the web loading screen).
// One body shape with a face, in the spirit of the `bot-avatars` package:
// each type has its own shape and colour; the face is eyes, plus a mouth
// while working, and shut lids while sleeping.
//
// Props mirror the bot-avatars API the owner asked for:
//   type: the body shape | state: default | working | sleeping | size: px

export type BotAvatarType =
  | "clover"
  | "flower"
  | "ghost"
  | "star"
  | "circle"
  | "square"
  | "triangle"
  | "drop";

export type BotAvatarState = "default" | "working" | "sleeping";

export const BOT_AVATAR_TYPES: BotAvatarType[] = [
  "clover",
  "flower",
  "ghost",
  "star",
  "circle",
  "square",
  "triangle",
  "drop",
];

const TYPE_COLORS: Record<BotAvatarType, string> = {
  clover: "#22c55e",
  flower: "#f472b6",
  ghost: "#e2e8f0",
  star: "#fde047",
  circle: "#fb923c",
  square: "#38bdf8",
  triangle: "#facc15",
  drop: "#38bdf8",
};

const STAR_POINTS =
  "50,8 61.8,38.2 94,39.1 69.4,59.4 77,91 50,72.5 23,91 30.6,59.4 6,39.1 38.2,38.2";
const TRIANGLE_POINTS = "50,10 90,85 10,85";
const GHOST_PATH =
  "M50 10 C30 10 18 26 18 46 L18 82 L27 74 L36 82 L45 74 L54 82 L63 74 L72 82 L82 74 L82 46 C82 26 70 10 50 10 Z";
const DROP_PATH =
  "M50 8 C50 8 18 44 18 62 A32 32 0 0 0 82 62 C82 44 50 8 50 8 Z";

function Body({ type, color }: { type: BotAvatarType; color: string }) {
  switch (type) {
    case "circle":
      return <circle cx="50" cy="50" r="40" fill={color} />;
    case "square":
      return <rect x="12" y="12" width="76" height="76" rx="18" fill={color} />;
    case "triangle":
      return <polygon points={TRIANGLE_POINTS} fill={color} />;
    case "star":
      return <polygon points={STAR_POINTS} fill={color} />;
    case "ghost":
      return <path d={GHOST_PATH} fill={color} />;
    case "drop":
      return <path d={DROP_PATH} fill={color} />;
    case "flower":
      return (
        <g fill={color}>
          <circle cx="50" cy="22" r="16" />
          <circle cx="78" cy="50" r="16" />
          <circle cx="67" cy="79" r="16" />
          <circle cx="33" cy="79" r="16" />
          <circle cx="22" cy="50" r="16" />
          <circle cx="50" cy="50" r="18" fill="#ffffff" opacity="0.35" />
        </g>
      );
    case "clover":
      return (
        <g fill={color}>
          <circle cx="50" cy="30" r="19" />
          <circle cx="72" cy="56" r="19" />
          <circle cx="28" cy="56" r="19" />
          <circle cx="50" cy="62" r="19" />
        </g>
      );
  }
}

export function BotAvatar({
  type = "clover",
  state = "default",
  size = 64,
}: {
  type?: BotAvatarType;
  state?: BotAvatarState;
  size?: number;
}) {
  const color = TYPE_COLORS[type];
  // Light bodies (ghost, star) get dark faces; the rest get light faces.
  const ink = type === "ghost" || type === "star" ? "#0f172a" : "#ffffff";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={`Bot avatar ${type}`}
    >
      <Body type={type} color={color} />
      {/* shine */}
      <circle cx="36" cy="32" r="8" fill={ink} opacity="0.25" />
      {/* face */}
      {state === "sleeping" ? (
        <g stroke={ink} strokeWidth="3" strokeLinecap="round">
          <line x1="30" y1="48" x2="42" y2="48" />
          <line x1="58" y1="48" x2="70" y2="48" />
        </g>
      ) : (
        <g fill={ink}>
          <circle cx="36" cy="46" r="5" />
          <circle cx="64" cy="46" r="5" />
        </g>
      )}
      {state === "working" && (
        <ellipse cx="50" cy="64" rx="7" ry="9" fill={ink} />
      )}
    </svg>
  );
}
