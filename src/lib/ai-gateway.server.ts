import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

export type AIModel = "gpt-4o-mini" | "gemini-flash";

export function getModelProvider(model: AIModel = "gpt-4o-mini") {
  if (model === "gemini-flash") {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("Missing LOVABLE_API_KEY");
    const lovable = createOpenAICompatible({
      name: "lovable",
      baseURL: "https://ai.gateway.lovable.dev/v1",
      headers: {
        "Lovable-API-Key": key,
        "X-Lovable-AIG-SDK": "vercel-ai-sdk",
      },
    });
    return lovable("google/gemini-3-flash-preview");
  }

  // Default: bluesminds.com → GPT-4o-mini
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("Missing OPENAI_API_KEY");
  const bluesminds = createOpenAICompatible({
    name: "bluesminds",
    baseURL: "https://api.bluesminds.com/v1",
    headers: {
      Authorization: `Bearer ${key}`,
    },
  });
  return bluesminds("gpt-4o-mini");
}

export function createLovableAiGatewayProvider(lovableApiKey: string) {
  return createOpenAICompatible({
    name: "lovable",
    baseURL: "https://ai.gateway.lovable.dev/v1",
    headers: {
      "Lovable-API-Key": lovableApiKey,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
  });
}
