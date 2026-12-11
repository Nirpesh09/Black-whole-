// @vitest-environment node
import { once } from "node:events";
import { createServer } from "node:http";
import { jsonSchema, streamText, tool } from "ai";
import { expect, it, vi } from "vitest";
import { getModelProvider } from "../ai-gateway.server";
import { OMNIROUTE_MODEL_ID } from "../omniroute-config.server";

vi.mock("../ai-pool-keys.server", () => ({ poolKeyOverride: () => null }));

it("parses and executes a fixture tool through OmniRoute over real loopback HTTP with no provider fallback", async () => {
  const model = "harness2-scripted-fixture";
  const key = "unit-fixture-key";
  const title = "Workshop demo";
  const prompt = "Record the fixture workshop title.";
  const paths: string[] = [];
  const requests: Array<{ model?: string; stream?: boolean; messages?: unknown }> = [];
  const authHeaders: Array<string | undefined> = [];

  const server = createServer(async (req, res) => {
    paths.push(req.url ?? "");
    authHeaders.push(req.headers.authorization);
    if (req.method !== "POST" || req.url !== "/v1/chat/completions") {
      res.writeHead(404).end();
      return;
    }
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += String(chunk);
        if (raw.length > 8192) {
          res.writeHead(413).end();
          return;
        }
      }
      const input = JSON.parse(raw);
      requests.push(input);
      const chunks = [
        {
          delta: {
            role: "assistant",
            tool_calls: [
              {
                index: 0,
                id: "fixture-call",
                type: "function",
                function: { name: "record_title", arguments: JSON.stringify({ title }) },
              },
            ],
          },
          finish_reason: null,
        },
        { delta: {}, finish_reason: "tool_calls" },
      ];
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      for (const choice of chunks) {
        res.write(
          "data: " +
            JSON.stringify({
              id: "fixture-stream",
              object: "chat.completion.chunk",
              created: 1,
              model,
              choices: [{ index: 0, ...choice }],
            }) +
            "\n\n",
        );
      }
      res.end("data: [DONE]\n\n");
    } catch {
      if (!res.headersSent) res.writeHead(400);
      res.end();
    }
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const bound = server.address();
  if (!bound || typeof bound === "string") throw new Error("No loopback port");
  const base = "http://127.0.0.1:" + bound.port + "/v1";
  const realFetch = globalThis.fetch;
  const strictFetch: typeof fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== base + "/chat/completions") {
      throw new Error("Provider fixture refuses non-loopback transport");
    }
    return realFetch(input, { ...init, redirect: "error" });
  };

  try {
    vi.stubEnv("OMNIROUTE_BASE_URL", base);
    vi.stubEnv("OMNIROUTE_GATEWAY_KEY", key);
    vi.stubEnv("OMNIROUTE_FREE_COMBO", model);
    vi.stubGlobal("fetch", strictFetch);
    const stream = streamText({
      model: getModelProvider(OMNIROUTE_MODEL_ID),
      prompt,
      tools: {
        record_title: tool({
          description: "Return only the title of the private test fixture.",
          inputSchema: jsonSchema<{ title: string }>({
            type: "object",
            properties: { title: { type: "string" } },
            required: ["title"],
            additionalProperties: false,
          }),
          execute: async ({ title: observedTitle }) => ({ observedTitle }),
        }),
      },
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(3000),
    });
    const calls = await stream.toolCalls;
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ toolName: "record_title", input: { title } });
    expect(await stream.toolResults).toEqual([
      expect.objectContaining({ toolName: "record_title", output: { observedTitle: title } }),
    ]);
    expect(await stream.finishReason).toBe("tool-calls");
    expect(paths).toEqual(["/v1/chat/completions"]);
    expect(authHeaders).toEqual(["Bearer " + key]);
    expect(requests).toEqual([
      expect.objectContaining({
        model,
        stream: true,
        messages: expect.arrayContaining([
          expect.objectContaining({ role: "user", content: prompt }),
        ]),
      }),
    ]);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
});
