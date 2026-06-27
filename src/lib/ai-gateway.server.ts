import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createAnthropic } from "@ai-sdk/anthropic";

// Patch global WebSocket for Node.js < 22 (Anthropic SDK requires it)
if (typeof globalThis.WebSocket === "undefined") {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ws = require("ws");
    // @ts-expect-error patching global
    globalThis.WebSocket = ws.WebSocket ?? ws;
  } catch {
    /* ws not installed, ignore */
  }
}

export type AIModel = "gemini-flash" | "claude-opus";

export function getModelProvider(model: AIModel = "gemini-flash") {
  if (model === "claude-opus") {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) throw new Error("Missing ANTHROPIC_API_KEY");
    const anthropic = createAnthropic({ apiKey: key });
    return anthropic("claude-opus-4-5");
  }

  // Default: Lovable AI Gateway → Gemini Flash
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
