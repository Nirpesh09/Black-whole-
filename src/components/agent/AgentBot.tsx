import { useMemo } from "react";
import { BotAvatar, type BotAvatarType } from "bot-avatars";

export type FaceState = "idle" | "listening" | "thinking" | "speaking" | "working";

/**
 * The eighteen bodies bot-avatars ships. Each workspace picks one of these
 * deterministically from its project id, so the same workspace always wears
 * the same body (reloading doesn't swap it under you) but different
 * workspaces get different-looking agents.
 */
const BOT_TYPES: BotAvatarType[] = [
  "clover", "flower", "triangle", "square", "blob", "ghost", "circle", "drop",
  "star", "droid", "mech", "alien", "hexagon", "cat", "cloud", "pill", "pebble", "puddle",
];

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Deterministic body + seed for a given workspace, stable across reloads. */
export function avatarForProject(projectId: string | undefined | null): { type: BotAvatarType; seed: number } {
  const key = projectId || "default";
  const h = hashString(key);
  return { type: BOT_TYPES[h % BOT_TYPES.length], seed: (h % 97) / 97 };
}

/**
 * The agent's body — a living bot avatar from the bot-avatars library
 * (https://libraries.dev/bots.html). It looks around while idle, and while
 * it thinks, streams or works it hops and spins in the working state.
 *
 * `type`/`seed` let each workspace wear its own body (see avatarForProject);
 * omit them for the default droid. `showLabel={false}` drops the state
 * caption for inline uses, like the small mark next to a chat message.
 */
export function AgentBot({
  state = "idle",
  size = 64,
  label,
  type = "droid",
  seed = 0.42,
  showLabel = true,
}: {
  state?: FaceState;
  size?: number;
  label?: string;
  type?: BotAvatarType;
  seed?: number;
  showLabel?: boolean;
}) {
  const busy = state === "thinking" || state === "speaking" || state === "working";
  const avatar = useMemo(
    () => (
      <BotAvatar
        type={type}
        face="mouth"
        state={busy ? "working" : "default"}
        size={size}
        theme="dark"
        shading="fabric"
        seed={seed}
      />
    ),
    [type, busy, size, seed],
  );

  if (!showLabel) return avatar;

  return (
    <div className="flex flex-col items-center gap-2">
      {avatar}
      <span className="text-xs font-medium capitalize text-muted-foreground">
        {label ?? (state === "idle" ? "Ready" : state)}
      </span>
    </div>
  );
}
