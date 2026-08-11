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
  vendor: "Google" | "OpenAI";
};

export const WARP_MODELS: WarpModel[] = [
  {
    id: "google/gemini-3.6-flash",
    label: "Gemini 3.6 Flash",
    hint: "Fast coding and agentic workflows",
    locked: false,
    vendor: "Google",
  },
  {
    id: "google/gemini-3.5-flash",
    label: "Gemini 3.5 Flash",
    hint: "Fast coding and reasoning",
    locked: false,
    vendor: "Google",
  },
  {
    id: "google/gemini-3.1-flash-lite",
    label: "Gemini 3.1 Flash Lite",
    hint: "Lightweight and high-volume tasks",
    locked: false,
    vendor: "Google",
  },
  {
    id: "google/gemini-3-flash-preview",
    label: "Gemini 3 Flash Preview",
    hint: "Fast general-purpose generation",
    locked: false,
    vendor: "Google",
  },
  {
    id: "google/gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    hint: "Balanced speed and intelligence",
    locked: false,
    vendor: "Google",
  },
  {
    id: "google/gemini-2.5-flash-lite",
    label: "Gemini 2.5 Flash Lite",
    hint: "Lowest-cost simple tasks",
    locked: false,
    vendor: "Google",
  },
  {
    id: "google/gemini-2.5-pro",
    label: "Gemini 2.5 Pro",
    hint: "Deep reasoning, coding and research",
    locked: true,
    vendor: "Google",
  },
  {
    id: "google/gemini-3.1-pro-preview",
    label: "Gemini 3.1 Pro Preview",
    hint: "Advanced coding and long context",
    locked: true,
    vendor: "Google",
  },
  {
    id: "openai/gpt-5-nano",
    label: "GPT-5 Nano",
    hint: "Quick, simple and high-volume tasks",
    locked: false,
    vendor: "OpenAI",
  },
  {
    id: "openai/gpt-5-mini",
    label: "GPT-5 Mini",
    hint: "Balanced assistants and workflows",
    locked: false,
    vendor: "OpenAI",
  },
  {
    id: "openai/gpt-5",
    label: "GPT-5",
    hint: "Accuracy-critical reasoning",
    locked: true,
    vendor: "OpenAI",
  },
  {
    id: "openai/gpt-5.2",
    label: "GPT-5.2",
    hint: "Complex reasoning and deep coding",
    locked: true,
    vendor: "OpenAI",
  },
  {
    id: "openai/gpt-5.4-nano",
    label: "GPT-5.4 Nano",
    hint: "Fast summaries and classification",
    locked: false,
    vendor: "OpenAI",
  },
  {
    id: "openai/gpt-5.4-mini",
    label: "GPT-5.4 Mini",
    hint: "Efficient coding and reasoning",
    locked: false,
    vendor: "OpenAI",
  },
  {
    id: "openai/gpt-5.4",
    label: "GPT-5.4",
    hint: "Complex coding and long context",
    locked: true,
    vendor: "OpenAI",
  },
  {
    id: "openai/gpt-5.4-pro",
    label: "GPT-5.4 Pro",
    hint: "Deep research and advanced coding",
    locked: true,
    vendor: "OpenAI",
  },
  {
    id: "openai/gpt-5.5",
    label: "GPT-5.5",
    hint: "Frontier quality for big builds",
    locked: true,
    vendor: "OpenAI",
  },
  {
    id: "openai/gpt-5.5-pro",
    label: "GPT-5.5 Pro",
    hint: "Frontier reasoning and engineering",
    locked: true,
    vendor: "OpenAI",
  },
  {
    id: "openai/gpt-5.6-luna",
    label: "GPT-5.6 Luna",
    hint: "Fast, low-cost website changes",
    locked: false,
    vendor: "OpenAI",
  },
  {
    id: "openai/gpt-5.6-terra",
    label: "GPT-5.6 Terra",
    hint: "Balanced everyday website builds",
    locked: false,
    vendor: "OpenAI",
  },
  {
    id: "openai/gpt-5.6-sol",
    label: "GPT-5.6 Sol",
    hint: "Most capable coding and agent model",
    locked: true,
    vendor: "OpenAI",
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
