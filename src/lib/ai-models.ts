// Black Whole serving modes — SERVER-SIDE ONLY since the auto-router
// redesign: users never pick or see a mode; the router (ai-router.server.ts)
// classifies each prompt and chooses the backend. This catalog now only
// describes the gateway classes and the two original pool legs the router
// can fall back to; the full pool registry lives in the router.
//   Power — fast, single-pass build.            (gateway class)
//   Max   — frontier class plus a refinement pass. (gateway class)
// Runs are charged in build credits (credits.server.ts), not per mode.

export type WarpModel = {
  /** Mode id persisted in localStorage and sent to the build API. "ultra" is
   *  the reserved Premium class — the picker renders its badge and quota copy
   *  for it, so the id stays in the union even while no row lists it yet. */
  id: "power" | "max" | "glm" | "xkiro" | "ultra";
  label: string;
  hint: string;
  /** Pro-only when true (owner bypasses). */
  locked: boolean;
  /** Requires the Premium plan and spends an Ultra credit per run. */
  premium?: boolean;
  /** Real Lovable AI Gateway model behind this mode. */
  gateway: string;
  /** Second-pass refinement (Max / Ultra). */
  refine: boolean;
  vendor: "Black Whole";
};

export const WARP_MODELS: WarpModel[] = [
  {
    id: "power",
    label: "Power",
    hint: "Fast, reliable builds for everyday work",
    locked: true,
    gateway: "google/gemini-3.6-flash",
    refine: false,
    vendor: "Black Whole",
  },
  {
    id: "max",
    label: "Max",
    hint: "Frontier reasoning with a second refinement pass",
    locked: true,
    gateway: "openai/gpt-5.4",
    refine: true,
    vendor: "Black Whole",
  },
  {
    id: "glm",
    label: "GLM · Free Pool",
    hint: "GLM-4.5-Flash on Black Whole's shared free pool",
    locked: true,
    gateway: "glm-4.5-flash",
    refine: false,
    vendor: "Black Whole",
  },
  {
    id: "xkiro",
    label: "xKiro · Free Pool",
    hint: "Qwen3 Coder Plus Free on Black Whole's shared free pool",
    locked: true,
    gateway: "qwen/qwen3-coder-plus:free",
    refine: false,
    vendor: "Black Whole",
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

export type ModelAccess = { isPro: boolean; isOwner?: boolean; isPremium?: boolean };

/** Black Whole-hosted modes are Pro/owner only; Ultra additionally needs Premium. */
export function canUseModel(id: string, opts: ModelAccess): boolean {
  const model = WARP_MODELS.find((m) => m.id === id);
  if (!model) return false;
  if (opts.isOwner) return true;
  if (model.premium) return !!opts.isPremium;
  return !model.locked || opts.isPro || !!opts.isPremium;
}

/** True when this id runs on a user-supplied provider key. */
export function isOwnKeyModel(id?: string | null): boolean {
  return !!id && id.startsWith("connection:");
}

/** Legacy: no mode spends a separate Ultra credit any more (build credits
 *  replaced that system in the redesign). Kept returning false so older
 *  call sites compile while they are cleaned up. */
export function isUltraModel(id?: string | null): boolean {
  void id;
  return false;
}

/** Resolves a requested mode to one the user is actually allowed to run. */
export function resolveAllowedModel(id: string | undefined | null, opts: ModelAccess): string {
  const wanted = findModel(id);
  return canUseModel(wanted.id, opts) ? wanted.id : DEFAULT_MODEL_ID;
}
