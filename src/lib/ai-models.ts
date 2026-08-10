// Shared (client-safe) catalogue of the AI models a user can build with.
// Every id here is a verified Lovable AI Gateway model that returns structured
// multi-file output. Locked models are Pro-only — the owner always has access.

export const OWNER_EMAIL = "parulnirpesh@gmail.com";

export type WarpModel = {
  /** Gateway model id. */
  id: string;
  /** Warp-branded name shown in the UI. */
  label: string;
  hint: string;
  /** Pro-only when true (owner bypasses). */
  locked: boolean;
};

export const WARP_MODELS: WarpModel[] = [
  {
    id: "google/gemini-3.6-flash",
    label: "Warp Turbo",
    hint: "Fast, great default for most sites",
    locked: false,
  },
  {
    id: "google/gemini-3.1-flash-lite",
    label: "Warp Lite",
    hint: "Cheapest and quickest — simple pages",
    locked: false,
  },
  {
    id: "openai/gpt-5.6-luna",
    label: "Warp Air",
    hint: "Low-latency builds with tidy code",
    locked: false,
  },
  {
    id: "openai/gpt-5.6-terra",
    label: "Warp Balanced",
    hint: "Better design taste, still quick",
    locked: false,
  },
  {
    id: "google/gemini-2.5-pro",
    label: "Warp Vision Pro",
    hint: "Strong multimodal reasoning",
    locked: true,
  },
  {
    id: "google/gemini-3.1-pro-preview",
    label: "Warp Nova Pro",
    hint: "Next-gen reasoning for complex briefs",
    locked: true,
  },
  {
    id: "openai/gpt-5.4-mini",
    label: "Warp Craft",
    hint: "Reliable coding for multi-page sites",
    locked: true,
  },
  {
    id: "openai/gpt-5.5",
    label: "Warp Ultra",
    hint: "Frontier quality for big builds",
    locked: true,
  },
  {
    id: "openai/gpt-5.6-sol",
    label: "Warp Max",
    hint: "The most capable model on Warp",
    locked: true,
  },
];

export const DEFAULT_MODEL_ID = WARP_MODELS[0].id;

export function findModel(id?: string | null): WarpModel {
  return WARP_MODELS.find((m) => m.id === id) ?? WARP_MODELS[0];
}

export function isOwnerEmail(email?: string | null): boolean {
  return (email ?? "").toLowerCase() === OWNER_EMAIL;
}

/** Free users can use unlocked models only; Pro and the owner get everything. */
export function canUseModel(id: string, opts: { isPro: boolean; email?: string | null }): boolean {
  const model = WARP_MODELS.find((m) => m.id === id);
  if (!model) return false;
  return !model.locked || opts.isPro || isOwnerEmail(opts.email);
}

/** Resolves a requested model to one the user is actually allowed to run. */
export function resolveAllowedModel(
  id: string | undefined | null,
  opts: { isPro: boolean; email?: string | null },
): string {
  const wanted = findModel(id);
  return canUseModel(wanted.id, opts) ? wanted.id : DEFAULT_MODEL_ID;
}
