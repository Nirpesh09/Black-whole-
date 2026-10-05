import { BotAvatar } from "bot-avatars";

export type FaceState = "idle" | "listening" | "thinking" | "speaking" | "working";

/**
 * Superagent's body — a living bot avatar from the bot-avatars library
 * (https://libraries.dev/bots.html). She looks around while idle, and
 * while she thinks, streams or works she hops and spins in the working
 * state. The canvas follows the pointer, so she feels present.
 */
export function AgentBot({
  state = "idle",
  size = 64,
  label,
}: {
  state?: FaceState;
  size?: number;
  label?: string;
}) {
  const busy = state === "thinking" || state === "speaking" || state === "working";
  return (
    <div className="flex flex-col items-center gap-2">
      <BotAvatar
        type="droid"
        face="mouth"
        state={busy ? "working" : "default"}
        size={size}
        theme="dark"
        shading="fabric"
        seed={0.42}
      />
      <span className="text-xs font-medium capitalize text-muted-foreground">
        {label ?? (state === "idle" ? "Ready" : state)}
      </span>
    </div>
  );
}
