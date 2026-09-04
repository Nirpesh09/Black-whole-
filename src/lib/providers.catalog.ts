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
  },
  {
    id: "mistral",
    name: "Mistral",
    format: "openai",
    baseUrl: "https://api.mistral.ai/v1",
    keyPlaceholder: "…",
    dashboard: "https://console.mistral.ai/usage",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    format: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    keyPlaceholder: "sk-or-…",
    dashboard: "https://openrouter.ai/credits",
    usageEndpoint: true,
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
    help: "Any OpenAI- or Anthropic-compatible endpoint",
  },
];

export function providerDef(id: string) {
  return PROVIDERS.find((p) => p.id === id);
}

