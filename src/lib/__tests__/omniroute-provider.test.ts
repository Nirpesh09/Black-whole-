// @vitest-environment node
import { generateText, streamText } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getModelProvider, getModelProviderOptions } from "../ai-gateway.server";
import { OMNIROUTE_MODEL_ID } from "../omniroute-config.server";

vi.mock("../ai-pool-keys.server", () => ({ poolKeyOverride: () => null }));

const base = "https://gateway.example.com/v1";
const model = "blackwhole-free";
const gatewayKey = "test-gateway-key";

function requestBody(init?: RequestInit) {
  return JSON.parse(String(init?.body)) as Record<string, unknown>;
}

describe("OmniRoute SDK transport (mock gateway)", () => {
  beforeEach(() => {
    vi.stubEnv("OMNIROUTE_BASE_URL", base);
    vi.stubEnv("OMNIROUTE_GATEWAY_KEY", gatewayKey);
    vi.stubEnv("OMNIROUTE_FREE_COMBO", model);
    vi.stubEnv("LOVABLE_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sends chat completions only to the configured combo", async () => {
    const transport = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe(base + "/chat/completions");
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer " + gatewayKey);
      expect(requestBody(init).model).toBe(model);
      return Response.json({
        id: "test-response",
        object: "chat.completion",
        created: 1,
        model,
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: "Gateway works" },
            finish_reason: "stop",
          },
        ],
        usage: { prompt_tokens: 4, completion_tokens: 2, total_tokens: 6 },
      });
    });
    vi.stubGlobal("fetch", transport);
    const result = await generateText({
      model: getModelProvider(OMNIROUTE_MODEL_ID),
      prompt: "Hello",
      maxRetries: 0,
    });
    expect(result.text).toBe("Gateway works");
    expect(transport).toHaveBeenCalledTimes(1);
    expect(getModelProviderOptions(OMNIROUTE_MODEL_ID, "expert")).toBeUndefined();
  });

  it("consumes a streamed response through the same gateway", async () => {
    const events = [
      { delta: { role: "assistant", content: "Hello" }, finish_reason: null },
      { delta: { content: " world" }, finish_reason: null },
      { delta: {}, finish_reason: "stop" },
    ];
    const transport = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe(base + "/chat/completions");
      expect(requestBody(init).stream).toBe(true);
      expect(requestBody(init).model).toBe(model);
      const body = events
        .map((choice) =>
          JSON.stringify({
            id: "test-stream",
            object: "chat.completion.chunk",
            created: 1,
            model,
            choices: [{ index: 0, ...choice }],
          }),
        )
        .map((event) => "data: " + event + "\n\n")
        .join("");
      return new Response(body + "data: [DONE]\n\n", {
        headers: { "content-type": "text/event-stream" },
      });
    });
    vi.stubGlobal("fetch", transport);
    const result = streamText({
      model: getModelProvider(OMNIROUTE_MODEL_ID),
      prompt: "Hello",
      maxRetries: 0,
    });
    expect(await result.text).toBe("Hello world");
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it("does not fall back to another endpoint on quota failure", async () => {
    const transport = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(base + "/chat/completions");
      return Response.json({ error: { message: "Quota exhausted" } }, { status: 429 });
    });
    vi.stubGlobal("fetch", transport);
    await expect(
      generateText({
        model: getModelProvider(OMNIROUTE_MODEL_ID),
        prompt: "Hello",
        maxRetries: 0,
      }),
    ).rejects.toThrow();
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it("fails before network access if gateway configuration is incomplete", () => {
    vi.stubEnv("OMNIROUTE_GATEWAY_KEY", "");
    const transport = vi.fn();
    vi.stubGlobal("fetch", transport);
    expect(() => getModelProvider(OMNIROUTE_MODEL_ID)).toThrow();
    expect(transport).not.toHaveBeenCalled();
  });
});
