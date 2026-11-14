// Ultra-only Fable models — served through the platform Coarena key.
//
// Standing rule "the model is never shown to the user" is overridden here
// by the owner's explicit 2026-11-11 order — but ONLY for Ultra users
// (the Ultra plan, plus staff: owner / super_admin / admin): the picker
// renders only for them, the server re-checks Ultra access on every
// Fable-routed request, and anyone else never sees the picker and any
// Fable value they send is ignored. "Auto" is today's behaviour (backend
// auto-selects silently).
//
// Client-safe: pure constants + guards, no server code. The Coarena caller
// lives in ai-gateway.server.ts; the $2 monthly limit in fable-limit.server.ts.
export type FableModelId = "fable-5" | "fable-5-1" | "fable-5-2";

export type FableSelection = "auto" | FableModelId;

export const FABLE_MODEL_IDS: FableModelId[] = ["fable-5", "fable-5-1", "fable-5-2"];

/** Coarena model id behind each picker id (verified live 2026-11-11). */
export const FABLE_COARENA_MODELS: Record<FableModelId, string> = {
  "fable-5": "claude-fable-5",
  "fable-5-1": "claude-fable-5-1",
  "fable-5-2": "claude-fable-5-2",
};

export const FABLE_OPTIONS: { id: FableSelection; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "fable-5", label: "Fable 5" },
  { id: "fable-5-1", label: "Fable 5.1" },
  { id: "fable-5-2", label: "Fable 5.2" },
];

/** Fable allowance per Ultra user, per calendar month. */
export const FABLE_MONTHLY_LIMIT_USD = 2;

export function isFableModelId(value: unknown): value is FableModelId {
  return value === "fable-5" || value === "fable-5-1" || value === "fable-5-2";
}

export function fableLabel(id: FableModelId): string {
  return id === "fable-5" ? "Fable 5" : id === "fable-5-1" ? "Fable 5.1" : "Fable 5.2";
}

/**
 * Which Fable model a send answers as — and the honest error when a
 * picked Fable model cannot run. These messages NAME the picked model
 * on purpose: the picker is an explicit Ultra/staff choice, so a failure
 * of that choice says which model failed instead of hiding behind a
 * generic "try again". Auto sends never name a model (see ai-errors).
 */
export function fableGateErrorMessage(
  id: FableModelId,
  reason: "cap" | "exhausted" | "key",
  limitUsd?: number,
): string {
  const label = fableLabel(id);
  if (reason === "key") {
    return `${label} is unavailable right now — the Fable service isn't set up. Try Auto for now.`;
  }
  if (reason === "exhausted") {
    // Each Coarena key's $5/day allowance resets at 00:00 UTC = 05:30 IST;
    // the pool total is $5 × key count. Name the time: "try again
    // tomorrow" left users guessing when.
    return `${label} is unavailable right now — the daily Fable allowance is used up on every key. It resets at 05:30 IST — try again after that, or use Auto for now.`;
  }
  const limit =
    typeof limitUsd === "number" && limitUsd > 0 ? `$${limitUsd.toFixed(2)}` : "$2";
  return `${label} can't run this send — your ${limit} Fable allowance for this month is used up. Buy more Fable credit or use Auto.`;
}

/** Name a picked Fable model in a stream failure: "Fable 5.2: <cause>". */
export function fableFailureMessage(id: FableModelId, detail: string): string {
  return `${fableLabel(id)}: ${detail}`;
}

/**
 * Identity instruction injected into a send's system prompt ONLY when the
 * user explicitly picked this Fable model and the server approved it.
 * It answers "which model are you?" (or similar) as the selected Fable
 * model — and names no other model. Auto sends never get this line, so
 * Auto reveals nothing about any model.
 */
export function fableIdentityLine(id: FableModelId): string {
  return (
    `When the user asks which model you are, answer that you are ${fableLabel(id)} — ` +
    `the model serving this conversation. Do not name any other model.`
  );
}
