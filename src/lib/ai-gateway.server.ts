import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

export type AIModel = "gpt-4o-mini" | "gemini-flash";

// Model IDs for Lovable gateway
const GATEWAY_MODEL_MAP: Record<AIModel, string> = {
  "gpt-4o-mini": "google/gemini-3-flash-preview",
  "gemini-flash": "google/gemini-3-flash-preview",
};

// Google AI direct model IDs (OpenAI-compatible endpoint)
const GOOGLE_MODEL_MAP: Record<AIModel, string> = {
  "gpt-4o-mini": "gemini-2.0-flash",
  "gemini-flash": "gemini-2.0-flash",
};

function getGatewayKey(): string | null {
  return process.env.LOVABLE_API_KEY ?? null;
}

function getGoogleKey(): string | null {
  return (
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ??
    process.env.GEMINI_API_KEY ??
    null
  );
}

function lovableGateway() {
  const key = getGatewayKey();
  if (!key) throw new Error("Missing LOVABLE_API_KEY.");
  return createOpenAICompatible({
    name: "lovable",
    baseURL: "https://ai.gateway.lovable.dev/v1",
    headers: { "Lovable-API-Key": key },
  });
}

function googleDirectProvider() {
  const key = getGoogleKey();
  if (!key) throw new Error("Missing GOOGLE_GENERATIVE_AI_API_KEY.");
  // Google exposes an OpenAI-compatible endpoint — works seamlessly with the AI SDK.
  return createOpenAICompatible({
    name: "google-direct",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    headers: { Authorization: `Bearer ${key}` },
  });
}

/**
 * Returns an AI SDK model provider. Prefers the Lovable gateway (if key is
 * set), otherwise falls back to Google AI directly using GOOGLE_GENERATIVE_AI_API_KEY.
 */
export function getModelProvider(model: AIModel = "gpt-4o-mini") {
  if (getGatewayKey()) {
    return lovableGateway()(GATEWAY_MODEL_MAP[model] ?? "google/gemini-3-flash-preview");
  }
  return googleDirectProvider()(GOOGLE_MODEL_MAP[model] ?? "gemini-2.0-flash");
}

export function createLovableAiGatewayProvider(_lovableApiKey?: string) {
  if (getGatewayKey()) return lovableGateway();
  return googleDirectProvider();
}

/**
 * Call Gemini directly for raw text / JSON output.
 * Checks GOOGLE_GENERATIVE_AI_API_KEY / GEMINI_API_KEY first, then gateway.
 */
export async function callGeminiDirect(opts: {
  prompt: string;
  jsonMode?: boolean;
  model?: string;
}): Promise<string> {
  const apiKey = getGoogleKey();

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
      console.error("[Gemini Direct] failed, trying AI SDK fallback:", e);
    }
  }

  // Final fallback via AI SDK (gateway or google direct)
  const { generateText } = await import("ai");
  const { text } = await generateText({
    model: getModelProvider("gemini-flash"),
    prompt: opts.prompt,
  });
  return text;
}
