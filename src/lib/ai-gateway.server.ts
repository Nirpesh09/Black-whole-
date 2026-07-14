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

/**
 * Call Gemini directly using the GEMINI_API_KEY secret.
 * Uses the @google/genai SDK for structured JSON output.
 * Falls back to the Lovable gateway if the key is absent.
 */
export async function callGeminiDirect(opts: {
  prompt: string;
  jsonMode?: boolean;
  model?: string;
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    try {
      const { GoogleGenAI } = await import("@google/genai");
      const genai = new GoogleGenAI({ apiKey });
      const response = await genai.models.generateContent({
        model: opts.model ?? "gemini-2.0-flash",
        contents: opts.prompt,
        config: opts.jsonMode
          ? { responseMimeType: "application/json" }
          : undefined,
      });
      return response.text ?? "";
    } catch (e) {
      console.error("[Gemini Direct] failed, falling back to gateway:", e);
    }
  }

  // Fallback: gateway via AI SDK
  const { generateText } = await import("ai");
  const { text } = await generateText({
    model: getModelProvider("gemini-flash"),
    prompt: opts.prompt,
  });
  return text;
}
