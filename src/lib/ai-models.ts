// Black Whole build modes. Users pick a curated mode, each backed by a real gateway
// model.
//   Power — fast, single-pass build.            (Pro)
//   Max   — frontier model plus a refinement pass. (Pro)
//   Ultra — the most capable reasoning model Black Whole can run. (Premium, metered)
// Power and Max run on Black Whole's own inference budget, so both are Pro / owner
// only. Ultra is Premium-only and spends a separate small monthly allowance
// because each run costs far more.
// Free accounts build by connecting their own provider API key (BYOK), which
// bypasses these modes entirely.

export type WarpModel = {
  /** Mode id persisted in localStorage and sent to the build API. */
  id: "power" | "max" | "ultra" | "ultra-astra";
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
    id: "ultra",
    label: "Ultra · Auto",
    hint: "Black Whole chooses the best verified reasoning model for this task",
    locked: true,
    premium: true,
    gateway: "openai/gpt-6-astra",
    refine: true,
    vendor: "Black Whole",
  },
  {
    id: "ultra-astra",
    label: "Ultra · GPT-6 Astra",
    hint: "Select Lovable AI's strongest zero-retention reasoning model",
    locked: true,
    premium: true,
    gateway: "openai/gpt-6-astra",
    refine: true,
    vendor: "Black Whole",
  },
];

export const DEFAULT_MODEL_ID = WARP_MODELS[0]!.id;

export function findModel(id?: string | null): WarpModel {
  return WARP_MODELS.find((m) => m.id === id) ?? WARP_MODELS[0]!;
}

/**
 * Ashna AI — platform-hosted models for Pro users, running on Black Whole's
 * own Ashna API keys (server-side, with automatic failover across keys).
 * The `id` is what the picker stores and the build API receives
 * ("ashna/<apiId>"); `apiId` is the exact model id on the Ashna API.
 */
export type AshnaModel = {
  /** Selection id, e.g. "ashna/gpt-6-astra". */
  id: string;
  label: string;
  hint: string;
  /** Exact model id on https://api.ashna.ai/v1/api. */
  apiId: string;
  /** Pro-only when true (owner bypasses). */
  locked: boolean;
};

export const ASHNA_MODELS: AshnaModel[] = [
  { id: "ashna/gpt-6-astra", label: "GPT-6 Astra", hint: "OpenAI flagship reasoning", apiId: "gpt-6-astra", locked: true },
  { id: "ashna/claude-sonnet-5", label: "Sonnet 5", hint: "Anthropic frontier, fast responses", apiId: "claude-sonnet-5", locked: true },
  { id: "ashna/deepseek-v4-pro", label: "DeepSeek V4 Pro", hint: "High capability, low cost", apiId: "deepseek-v4-pro", locked: true },
  { id: "ashna/kimi-2.6", label: "Kimi 2.6", hint: "Reasoning + vision", apiId: "kimi-2.6", locked: true },
  { id: "ashna/gpt-5.6-luna", label: "GPT-5.6 Luna", hint: "Low-latency, cheapest", apiId: "gpt-5.6-luna", locked: true },
];

/** True when this selection id runs on Black Whole's Ashna keys. */
export function isAshnaModel(id?: string | null): boolean {
  return !!id && id.startsWith("ashna/");
}

export function findAshnaModel(id?: string | null): AshnaModel | undefined {
  return ASHNA_MODELS.find((m) => m.id === id);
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
  const ashna = findAshnaModel(id);
  if (ashna) {
    if (opts.isOwner) return true;
    return !ashna.locked || opts.isPro;
  }
  const model = WARP_MODELS.find((m) => m.id === id);
  if (!model) return false;
  if (opts.isOwner) return true;
  if (model.premium) return !!opts.isPremium;
  return !model.locked || opts.isPro;
}

/** True when this id runs on a user-supplied provider key. */
export function isOwnKeyModel(id?: string | null): boolean {
  return !!id && id.startsWith("connection:");
}

/** True when running this mode spends an Ultra credit. */
export function isUltraModel(id?: string | null): boolean {
  return !!id && findModel(id).premium === true && id.startsWith("ultra");
}

/** Resolves a requested mode to one the user is actually allowed to run. */
export function resolveAllowedModel(id: string | undefined | null, opts: ModelAccess): string {
  const wanted = findModel(id);
  return canUseModel(wanted.id, opts) ? wanted.id : DEFAULT_MODEL_ID;
}
