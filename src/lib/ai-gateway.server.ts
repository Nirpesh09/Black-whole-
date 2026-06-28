import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

export type AIModel = "gpt-4o-mini" | "gemini-flash";

export function getModelProvider(_model: AIModel = "gpt-4o-mini") {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("Missing OPENAI_API_KEY. Please add it in the Replit Secrets tab.");

  const bluesminds = createOpenAICompatible({
    name: "bluesminds",
    baseURL: "https://api.bluesminds.com/v1",
    headers: {
      Authorization: `Bearer ${key}`,
    },
  });

  return bluesminds("gpt-4o-mini");
}

export function createLovableAiGatewayProvider(_lovableApiKey: string) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("Missing OPENAI_API_KEY.");

  return createOpenAICompatible({
    name: "bluesminds",
    baseURL: "https://api.bluesminds.com/v1",
    headers: {
      Authorization: `Bearer ${key}`,
    },
  });
}
