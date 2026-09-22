import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenAI } from "@ai-sdk/openai";
import { DEFAULT_MODEL_ID, gatewayModelFor } from "./ai-models";

/** Legacy aliases kept so existing call sites keep working. */
export type AIModel = "gpt-4o-mini" | "gemini-flash" | (string & {});

const LEGACY_ALIASES: Record<string, string> = {
  "gpt-4o-mini": DEFAULT_MODEL_ID,
  "gemini-flash": DEFAULT_MODEL_ID,
};

// Google AI direct model IDs (OpenAI-compatible endpoint), used only as a fallback.
const GOOGLE_FALLBACK_MODEL = "gemini-2.0-flash";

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
    // Required: without this the SDK sends json_object and every structured
    // (multi-file) generation fails with "response did not match schema".
    supportsStructuredOutputs: true,
    headers: {
      "Lovable-API-Key": key,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
    fetch: async (input, init) => {
      const res = await fetch(input as RequestInfo, init);
      if (!res.ok) {
        const clone = res.clone();
        console.log("[dbg] req", String(init?.body ?? "").length, String(init?.body ?? "").slice(0, 1500));
        console.log("[dbg] res", res.status, (await clone.text()).slice(0, 500));
      }
      return res;
    },
  });
}

function lovableResponses() {
  const key = getGatewayKey();
  if (!key) throw new Error("Missing LOVABLE_API_KEY.");
  return createOpenAI({
    baseURL: "https://ai.gateway.lovable.dev/v1",
    apiKey: key,
    headers: {
      "Lovable-API-Key": key,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
  });
}

function googleDirectProvider() {
  const key = getGoogleKey();
  if (!key) throw new Error("Missing GOOGLE_GENERATIVE_AI_API_KEY.");
  return createOpenAICompatible({
    name: "google-direct",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${key}` },
  });
}

/**
 * BYOK support — a model id of the form
 *   byok|<format>|<baseUrl>|<modelId>
 * is routed to the user's own provider using the key registered for this
 * request. Keys live only in memory for the duration of the run.
 */
const byokKeys = new Map<string, string>();

export function byokToken(opts: { format: string; baseUrl: string; modelId: string }) {
  return `byok|${opts.format}|${opts.baseUrl}|${opts.modelId}`;
}

export function registerByokKey(token: string, apiKey: string) {
  byokKeys.set(token, apiKey);
}

export function releaseByokKey(token: string) {
  byokKeys.delete(token);
}

export function isByok(model?: string | null): boolean {
  return !!model && model.startsWith("byok|");
}

function byokProvider(token: string) {
  const [, format, baseUrl, ...rest] = token.split("|");
  const modelId = rest.join("|");
  const apiKey = byokKeys.get(token);
  if (!apiKey) throw new Error("This provider connection is unavailable for this run.");
  if (format === "anthropic") {
    return createOpenAICompatible({
      name: "byok-anthropic",
      baseURL: `${baseUrl.replace(/\/$/, "")}`,
      supportsStructuredOutputs: false,
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    })(modelId);
  }
  return createOpenAICompatible({
    name: "byok",
    baseURL: baseUrl.replace(/\/$/, ""),
    supportsStructuredOutputs: true,
    headers: { Authorization: `Bearer ${apiKey}` },
  })(modelId);
}

/** Maps any incoming id (legacy alias or catalogue id) to a real gateway model id. */
export function resolveGatewayModelId(model?: AIModel | null): string {
  if (!model) return gatewayModelFor(DEFAULT_MODEL_ID);
  const aliased = LEGACY_ALIASES[model] ?? model;
  return gatewayModelFor(aliased);
}

/**
 * Returns an AI SDK model provider. Prefers the Lovable gateway (if key is
 * set), otherwise falls back to Google AI directly.
 */
export function getModelProvider(model: AIModel = DEFAULT_MODEL_ID) {
  if (isByok(model)) return byokProvider(model as string);
  const modelId = resolveGatewayModelId(model);
  if (getGatewayKey()) {
    return modelId.startsWith("openai/")
      ? lovableResponses().responses(modelId)
      : lovableGateway()(modelId);
  }
  return googleDirectProvider()(GOOGLE_FALLBACK_MODEL);
}

/** Request options required by stateless OpenAI Responses models. */
export function getModelProviderOptions(model?: AIModel | null) {
  if (isByok(model)) return undefined;
  const modelId = resolveGatewayModelId(model);
  if (!getGatewayKey() || !modelId.startsWith("openai/")) return undefined;
  return {
    openai: {
      forceReasoning: true,
      reasoningEffort: "medium",
      reasoningSummary: "auto",
      store: false,
      include: ["reasoning.encrypted_content"],
    },
  };
}

export function createLovableAiGatewayProvider(_lovableApiKey?: string) {
  if (getGatewayKey()) return lovableGateway();
  return googleDirectProvider();
}

/**
 * Call the model directly for raw text / JSON output.
 */
export async function callGeminiDirect(opts: {
  prompt: string;
  jsonMode?: boolean;
  model?: string;
}): Promise<string> {
  const apiKey = getGoogleKey();

  if (!getGatewayKey() && apiKey) {
    try {
      const { GoogleGenAI } = await import("@google/genai");
      const genai = new GoogleGenAI({ apiKey });
      const response = await genai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: opts.prompt,
        config: opts.jsonMode ? { responseMimeType: "application/json" } : undefined,
      });
      return response.text ?? "";
    } catch (e) {
      console.error("[Gemini Direct] failed, trying AI SDK fallback:", e);
    }
  }

  const { generateText } = await import("ai");
  const { text } = await generateText({
    model: getModelProvider(opts.model),
    prompt: opts.prompt,
  });
  return text;
}
