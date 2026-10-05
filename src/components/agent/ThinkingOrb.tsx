import { ThinkingOrb, type OrbState } from "thinking-orbs";

/**
 * Map a running tool (e.g. "tool-browser_open") or chat status to one of the
 * orb's hand-tuned states.
 */
export function orbStateFor(toolType?: string): OrbState {
  const t = (toolType ?? "").replace(/^tool-/, "");
  if (/search|browse|browser|fetch|open|connect|link/.test(t)) return "searching";
  if (/command|terminal|shell|run|skill|build|write|file/.test(t)) return "working";
  if (/extract|think|plan|remember|recall|project/.test(t)) return "solving";
  if (/screenshot|shot|screen/.test(t)) return "shaping";
  return "working";
}

/**
 * The app's orb: dark-tuned (the whole studio is dark), inline scale by
 * default. Used anywhere the AI is "thinking" instead of a spinner.
 */
export function AgentOrb({
  state = "working",
  size = 20,
  speed = 1,
  className,
}: {
  state?: OrbState;
  size?: 20 | 32 | 64;
  speed?: number;
  className?: string;
}) {
  return (
    <ThinkingOrb
      state={state}
      size={size}
      speed={speed}
      theme="dark"
      className={className}
      aria-label={`Agent is ${state}`}
    />
  );
}
