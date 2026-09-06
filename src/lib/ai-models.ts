// Warp build modes. The old raw model catalogue is gone — users now pick
// between two curated modes, each backed by a real gateway model.
//   Power — fast, single-pass build.
//   Max   — frontier model plus a refinement pass.
// Both run on Warp's own inference budget, so both are Pro / owner only.
// Free accounts build by connecting their own provider API key (BYOK), which
// bypasses these modes entirely.

export const OWNER_EMAIL = "parulnirpesh@gmail.com";

export type WarpModel = {
  /** Mode id persisted in localStorage and sent to the build API. */
  id: "power" | "max";
  label: string;
  hint: string;
  /** Pro-only when true (owner bypasses). */
  locked: boolean;
  /** Real Lovable AI Gateway model behind this mode. */
  gateway: string;
  /** Second-pass refinement (Max only). */
  refine: boolean;
  vendor: "Warp";
};

export const WARP_MODELS: WarpModel[] = [
  {
    id: "power",
    label: "Power",
    hint: "Fast, reliable builds for everyday work",
    locked: true,
    gateway: "google/gemini-3.6-flash",
    refine: false,
    vendor: "Warp",
  },
  {
    id: "max",
    label: "Max",
    hint: "Frontier reasoning with a second refinement pass",
    locked: true,
    gateway: "openai/gpt-5.4",
    refine: true,
    vendor: "Warp",
  },
];

export const DEFAULT_MODEL_ID = WARP_MODELS[0]!.id;

export function findModel(id?: string | null): WarpModel {
  return WARP_MODELS.find((m) => m.id === id) ?? WARP_MODELS[0]!;
}

/** Real gateway model id for a mode (also accepts a raw gateway id). */
export function gatewayModelFor(id?: string | null): string {
  const mode = WARP_MODELS.find((m) => m.id === id);
  if (mode) return mode.gateway;
  if (id && id.includes("/")) return id;
  return WARP_MODELS[0]!.gateway;
}

export function isOwnerEmail(email?: string | null): boolean {
  return (email ?? "").toLowerCase() === OWNER_EMAIL;
}

/** Warp-hosted modes are Pro/owner only. Free users connect their own key. */
export function canUseModel(id: string, opts: { isPro: boolean; email?: string | null }): boolean {
  const model = WARP_MODELS.find((m) => m.id === id);
  if (!model) return false;
  return !model.locked || opts.isPro || isOwnerEmail(opts.email);
}

/** Resolves a requested mode to one the user is actually allowed to run. */
/** True when this id runs on a user-supplied provider key. */
export function isOwnKeyModel(id?: string | null): boolean {
  return !!id && id.startsWith("connection:");
}

export function resolveAllowedModel(
  id: string | undefined | null,
  opts: { isPro: boolean; email?: string | null },
): string {
  const wanted = findModel(id);
  return canUseModel(wanted.id, opts) ? wanted.id : DEFAULT_MODEL_ID;
}
