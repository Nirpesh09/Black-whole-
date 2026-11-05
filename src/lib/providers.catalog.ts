/**
 * Client-safe provider catalogue (no secrets, no node imports).
 */
export type ApiFormat = "openai" | "anthropic" | "google" | "bedrock" | "custom";

export type ProviderDef = {
  id: string;
  name: string;
  format: ApiFormat;
  baseUrl?: string;
  keyPlaceholder: string;
  /** Where the user's real usage lives when the API does not expose it. */
  dashboard: string;
  /** True when the provider exposes a real usage/credit endpoint we can read. */
  usageEndpoint?: boolean;
  help?: string;
  /** Direct link to create a NEW free API key (shown by the "Free API" quick picker). */
  getKeyUrl?: string;
  /** True for providers with a genuinely free tier — surfaced in the quick picker. */
  freeTier?: boolean;
};

export const PROVIDERS: ProviderDef[] = [
  {
    id: "openai",
    name: "OpenAI",
    format: "openai",
    baseUrl: "https://api.openai.com/v1",
    keyPlaceholder: "sk-…",
    dashboard: "https://platform.openai.com/usage",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    format: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    keyPlaceholder: "sk-ant-…",
    dashboard: "https://console.anthropic.com/settings/usage",
  },
  {
    id: "google",
    name: "Google AI Studio",
    format: "google",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    keyPlaceholder: "AIza…",
    dashboard: "https://aistudio.google.com/app/apikey",
    getKeyUrl: "https://aistudio.google.com/app/apikey",
    freeTier: true,
    help: "Google AI Studio gives every account a free Gemini API key with a daily quota.",
  },
  {
    id: "groq",
    name: "Groq",
    format: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
    keyPlaceholder: "gsk-…",
    dashboard: "https://console.groq.com",
    getKeyUrl: "https://console.groq.com/keys",
    freeTier: true,
    help: "Groq's free tier needs no credit card — ultra-fast inference with daily quotas (e.g. 1,000 requests/day on free models).",
  },
  {
    id: "sambanova",
    name: "SambaNova",
    format: "openai",
    baseUrl: "https://api.sambanova.ai/v1",
    keyPlaceholder: "…",
    dashboard: "https://cloud.sambanova.ai",
    getKeyUrl: "https://cloud.sambanova.ai/apis",
    freeTier: true,
    help: "SambaNova's free tier applies while no payment method is linked, and its licence allows commercial use. Purpose-built chips, so it is among the fastest hosts.",
  },
  {
    id: "scaleway",
    name: "Scaleway",
    format: "openai",
    baseUrl: "https://api.scaleway.ai/v1",
    keyPlaceholder: "…",
    dashboard: "https://console.scaleway.com/generative-api/models",
    getKeyUrl: "https://console.scaleway.com/generative-api/models",
    freeTier: true,
    help: "Scaleway gives 1,000,000 free tokens once (EU/France hosting), no trial clock on the bucket.",
  },
  {
    id: "cerebras",
    name: "Cerebras",
    format: "openai",
    baseUrl: "https://api.cerebras.ai/v1",
    keyPlaceholder: "csk-…",
    dashboard: "https://cloud.cerebras.ai",
    getKeyUrl: "https://cloud.cerebras.ai/platform/api-keys",
    freeTier: true,
    help: "Cerebras free tier needs no card: ~1M tokens/day on open models, and it is the fastest host for coding models.",
  },
  {
    id: "githubmodels",
    name: "GitHub Models",
    format: "openai",
    baseUrl: "https://models.github.ai/inference",
    keyPlaceholder: "github_pat_…",
    dashboard: "https://github.com/settings/tokens",
    getKeyUrl: "https://github.com/settings/tokens",
    freeTier: true,
    help: "Any GitHub account can use Models free with a fine-grained token that has the models:read permission — no card, no new account.",
  },
  {
    id: "mistral",
    name: "Mistral",
    format: "openai",
    baseUrl: "https://api.mistral.ai/v1",
    keyPlaceholder: "…",
    dashboard: "https://console.mistral.ai/usage",
    getKeyUrl: "https://console.mistral.ai/api-keys",
    freeTier: true,
    help: "Mistral's free mode is on by default — no credit card required, with per-second rate limits.",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    format: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    keyPlaceholder: "sk-or-…",
    dashboard: "https://openrouter.ai/credits",
    getKeyUrl: "https://openrouter.ai/keys",
    usageEndpoint: true,
    freeTier: true,
    help: "OpenRouter offers several free (:free) models — create a key, then pick one below.",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    format: "openai",
    baseUrl: "https://api.deepseek.com/v1",
    keyPlaceholder: "sk-…",
    dashboard: "https://platform.deepseek.com/usage",
    usageEndpoint: true,
  },
  {
    id: "together",
    name: "Together AI",
    format: "openai",
    baseUrl: "https://api.together.xyz/v1",
    keyPlaceholder: "…",
    dashboard: "https://api.together.ai/settings/billing",
  },
  {
    id: "nvidia",
    name: "NVIDIA NIM",
    format: "openai",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    keyPlaceholder: "nvapi-…",
    dashboard: "https://build.nvidia.com",
    getKeyUrl: "https://build.nvidia.com",
    freeTier: true,
    help: "NVIDIA NIM gives free API access to open models. Create a key at build.nvidia.com. The Game Builder uses this key automatically for game projects.",
  },
  {
    id: "bedrock",
    name: "Amazon Bedrock",
    format: "bedrock",
    keyPlaceholder: "AKIA…:secret:us-east-1",
    dashboard: "https://console.aws.amazon.com/billing/home#/bills",
    help: "Paste as accessKeyId:secretAccessKey:region",
  },
  {
    id: "custom",
    name: "Custom provider",
    format: "custom",
    keyPlaceholder: "your API key",
    dashboard: "",
    freeTier: true,
    help: "Any OpenAI-compatible endpoint. If it doesn't expose a model list, set the exact Model ID yourself below.",
  },
];

export function providerDef(id: string) {
  return PROVIDERS.find((p) => p.id === id);
}

