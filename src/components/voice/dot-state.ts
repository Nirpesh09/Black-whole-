/* Dot state machine — the single source of truth for what the Dot shows.
   Every state here is reachable from a real signal in the overlay: a
   conversation phase, the retryable-wait window, a failed turn, or the
   live build steps. No state is ever driven by a timer alone, and no
   state exists that nothing can produce (approval arrives with the
   agent-action pipeline and maps here when it lands). */

export type DotState =
  | "starting"
  | "listening"
  | "thinking"
  | "speaking"
  | "working"
  | "complete"
  | "error"
  | "reconnecting"
  | "needs-tap"
  | "unsupported";

/** Conversation phases the overlay already tracks. */
export type DotPhase =
  | "starting"
  | "listening"
  | "thinking"
  | "speaking"
  | "building"
  | "needs-tap"
  | "unsupported";

const PHASE_TO_DOT: Record<DotPhase, DotState> = {
  starting: "starting",
  listening: "listening",
  thinking: "thinking",
  speaking: "speaking",
  building: "working",
  "needs-tap": "needs-tap",
  unsupported: "unsupported",
};

/** Resolve the Dot state: an explicit override (reconnecting / error /
    complete announcements) wins, otherwise the conversation phase maps. */
export function resolveDotState(
  phase: DotPhase,
  override: DotState | null,
): DotState {
  return override ?? PHASE_TO_DOT[phase];
}

export const DOT_LABEL: Record<DotState, string> = {
  starting: "Waking up…",
  listening: "Listening — Hindi or English",
  thinking: "Thinking…",
  speaking: "Speaking…",
  working: "Building your project…",
  complete: "Done",
  error: "Something went wrong — tell me to retry",
  reconnecting: "Reconnecting — still trying…",
  "needs-tap": "Microphone is off — you can type below",
  unsupported: "Voice is not supported in this browser — type below",
};

/** Status-dot colour for the panel, keyed by Dot state. */
export const DOT_STATUS_CLASS: Record<DotState, string> = {
  starting: "bg-white/40",
  listening: "animate-pulse bg-emerald-400",
  thinking: "animate-pulse bg-sky-400",
  speaking: "animate-pulse bg-white",
  working: "animate-pulse bg-amber-400",
  complete: "bg-emerald-400",
  error: "bg-red-400",
  reconnecting: "animate-pulse bg-amber-400",
  "needs-tap": "bg-white/40",
  unsupported: "bg-white/40",
};

/** Fraction of live build steps finished, for the Dot's progress arc. */
export function stepsProgress(
  steps: { state: "done" | "active" | "pending" }[],
): number {
  if (!steps.length) return 0;
  const done = steps.filter((s) => s.state === "done").length;
  return done / steps.length;
}
