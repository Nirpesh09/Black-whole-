// Owner-only own models — the trained Black Whole models, selectable in the
// workspace prompt bar by the owner ONLY.
//
// Standing rule "the model is never shown to the user" is overridden here by
// the owner's explicit 2026-11-11 order — but ONLY for him: the picker is
// rendered only when the signed-in identity has tier "owner", and the server
// re-checks ownership before honouring the choice. A non-owner never sees
// the picker and any model value they send is ignored.
//
// Client-safe: pure constants + guards, no server code. The Gradio caller
// lives in own-model.server.ts.
export type OwnModelId = "bw-glm-9b" | "bw-qwen-7b";

/**
 * `auto` and the house models are the normal picks. A connected CLI adds
 * `connection:<id>:<model>` ids (the BYOK lane), so the union stays open for
 * those while keeping the literal completions above.
 */
export type OwnModelSelection = "auto" | OwnModelId | (string & {});

export const OWN_MODEL_OPTIONS: { id: OwnModelSelection; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "bw-glm-9b", label: "Black Whole GLM-4-9B (own model)" },
  { id: "bw-qwen-7b", label: "Black Whole Qwen-7B (own model)" },
];

export function isOwnModelId(value: unknown): value is OwnModelId {
  return value === "bw-glm-9b" || value === "bw-qwen-7b";
}

export function ownModelLabel(id: OwnModelId): string {
  return id === "bw-glm-9b" ? "Black Whole GLM-4-9B" : "Black Whole Qwen-7B";
}
