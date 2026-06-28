import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

export type AIModel = "gpt-4o-mini" | "gemini-flash";

// Everything routes through the Lovable AI Gateway using Gemini.
// No external OpenAI / Replit key is used anymore.
const MODEL_MAP: Record<AIModel, string> = {
  "gpt-4o-mini": "google/gemini-3-flash-preview",
  "gemini-flash": "google/gemini-3-flash-preview",
};

function gateway() {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) throw new Error("Missing LOVABLE_API_KEY.");
  return createOpenAICompatible({
    name: "lovable",
    baseURL: "https://ai.gateway.lovable.dev/v1",
    headers: { "Lovable-API-Key": key },
  });
}

export function getModelProvider(model: AIModel = "gpt-4o-mini") {
  return gateway()(MODEL_MAP[model] ?? "google/gemini-3-flash-preview");
}

export function createLovableAiGatewayProvider(_lovableApiKey?: string) {
  return gateway();
}
