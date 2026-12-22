import { describe, it, expect } from "vitest";
import { ProviderCheckpoint, PreToolStreamBuffer } from "./provider-failover";
import { selectBestProvider } from "./best-provider.server";
import type { ModelMessage } from "ai";

describe("provider failover", () => {
  const base: ModelMessage[] = [{ role: "user", content: "Build an app" }];
  it("retains completed tool outputs and strips provider metadata", () => {
    const cp = new ProviderCheckpoint();
    cp.observe({ type: "tool-input-start", toolCallId: "a" });
    expect(cp.continuation(base)).toBeNull();
    cp.save([
      {
        role: "assistant",
        content: [
          { type: "reasoning", text: "provider-specific" },
          {
            type: "tool-call",
            toolCallId: "a",
            toolName: "write_file",
            input: { path: "test.js" },
            providerOptions: { test: { signature: "ignored" } },
          },
        ],
      },
      {
        role: "tool",
        content: [
          {
            type: "tool-result",
            toolCallId: "a",
            toolName: "write_file",
            output: { type: "text", value: "written" },
          },
        ],
      },
    ]);
    cp.observe({ type: "finish-step" });
    const resumed = cp.continuation(base);
    expect(resumed).toHaveLength(4);
    expect(JSON.stringify(resumed)).not.toContain("reasoning");
    expect(JSON.stringify(resumed)).not.toContain("providerOptions");
    expect(JSON.stringify(resumed)).toContain("written");
    cp.observe({ type: "text-delta", delta: "Next" });
    expect(cp.continuation(base)?.at(-2)?.content).toEqual("Next");
    cp.observe({ type: "tool-input-available", toolCallId: "b" });
    expect(cp.continuation(base)).toBeNull();
  });
  it("does not replay provider-executed or ambiguous actions", () => {
    const cp = new ProviderCheckpoint();
    cp.save([
      {
        role: "assistant",
        content: [
          {
            type: "tool-call",
            toolCallId: "x",
            toolName: "send",
            input: {},
            providerExecuted: true,
          },
        ],
      },
    ]);
    expect(cp.continuation(base)).toBeNull();
    expect(new ProviderCheckpoint().continuation(base)).toEqual(base);
  });
  it("demotes an exhausted model and preserves healthy tool-capable fallbacks", () => {
    const now = Date.now();
    const candidates = ["inceptionlabs", "xkiro", "pollinations"].map((id) => ({
      id,
      configured: true,
      supportsStructuredOutputs: true,
      coolingDown: false,
    }));
    const snapshot = {
      inceptionlabs: {
        ok: false,
        at: now,
        ms: 1,
        okStreak: 0,
        failStreak: 1,
        failKind: "capacity" as const,
        toolCapable: true,
      },
      xkiro: { ok: true, at: now, ms: 10, okStreak: 1, failStreak: 0, toolCapable: true },
      pollinations: { ok: true, at: now, ms: 5, okStreak: 1, failStreak: 0, toolCapable: false },
    };
    const selected = selectBestProvider({
      routeClass: "build",
      candidates,
      health: snapshot,
      now,
      maxAttempts: candidates.length,
    });
    expect(selected.attempts).toEqual(["xkiro"]);
    expect(
      selectBestProvider({
        routeClass: "build",
        candidates,
        health: { ...snapshot, xkiro: { ...snapshot.xkiro, ok: false, failKind: "capacity" } },
        now,
        maxAttempts: candidates.length,
      }).noHealthyProvider,
    ).toBe(true);
  });
});

import { streamText, stepCountIs, tool, jsonSchema, simulateReadableStream } from "ai";
import { MockLanguageModelV3 } from "ai/test";

it("continues a real SDK stream on another model without repeating a completed tool", async () => {
  const cp = new ProviderCheckpoint();
  const base: ModelMessage[] = [{ role: "user", content: "Save the draft, then summarize." }];
  const usage = {
    inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 5, text: 5, reasoning: 0 },
  };
  let executed = 0;
  const tools = {
    saveDraft: tool({
      inputSchema: jsonSchema<{ name: string }>({
        type: "object",
        properties: { name: { type: "string" } },
        required: ["name"],
      }),
      execute: async () => {
        executed++;
        return "saved-draft-123";
      },
    }),
  };
  let step = 0;
  const primary = new MockLanguageModelV3({
    provider: "mock-primary",
    doStream: async () => {
      if (step++ > 0) throw new Error("402 provider quota exhausted");
      return {
        stream: simulateReadableStream({
          chunks: [
            { type: "stream-start", warnings: [] },
            {
              type: "tool-call",
              toolCallId: "save",
              toolName: "saveDraft",
              input: '{"name":"draft"}',
            },
            { type: "finish", finishReason: { unified: "tool-calls", raw: "tool_calls" }, usage },
          ],
        }),
      };
    },
  });
  const first = streamText({
    model: primary,
    messages: base,
    tools,
    maxRetries: 0,
    stopWhen: stepCountIs(4),
    onStepFinish: ({ response }) => cp.save(response.messages),
    onError: () => {},
  });
  for await (const chunk of first.toUIMessageStream({ onError: () => "temporary failure" })) {
    cp.observe(chunk);
  }
  const resumed = cp.continuation(base);
  expect(resumed).not.toBeNull();
  expect(JSON.stringify(resumed)).toContain("saved-draft-123");
  expect(executed).toBe(1);
  const backup = new MockLanguageModelV3({
    provider: "mock-backup",
    doStream: async ({ prompt }) => {
      expect(JSON.stringify(prompt)).toContain("saved-draft-123");
      expect(JSON.stringify(prompt)).toContain("Save the draft, then summarize.");
      return {
        stream: simulateReadableStream({
          chunks: [
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "summary" },
            { type: "text-delta", id: "summary", delta: "Draft saved." },
            { type: "text-end", id: "summary" },
            { type: "finish", finishReason: { unified: "stop", raw: "stop" }, usage },
          ],
        }),
      };
    },
  });
  const second = streamText({ model: backup, messages: resumed!, tools, maxRetries: 0 });
  expect(await second.text).toBe("Draft saved.");
  expect(executed).toBe(1);
});

describe("provisional Superagent work stream", () => {
  it("discards each unaccepted prose attempt instead of leaking duplicate answers", () => {
    const first = new PreToolStreamBuffer(false);
    const second = new PreToolStreamBuffer(false);
    const start = { type: "text-start", id: "x" };
    const prose = { type: "text-delta", delta: "Done without doing anything" };
    expect(first.accept(start)).toEqual([]);
    expect(first.accept(prose)).toEqual([]);
    expect(first.released).toBe(false);
    expect(second.accept(prose)).toEqual([]);
    expect(second.released).toBe(false);
  });
  it("releases the original chunks in order once real tool work begins", () => {
    const gate = new PreToolStreamBuffer(false);
    const prose = { type: "text-delta", delta: "I'll check" };
    const toolStarted = { type: "tool-input-start", toolCallId: "real" };
    expect(gate.accept(prose)).toEqual([]);
    expect(gate.accept(toolStarted)).toEqual([prose, toolStarted]);
    expect(gate.released).toBe(true);
    const answer = { type: "text-delta", delta: "Complete" };
    expect(gate.accept(answer)).toEqual([answer]);
  });
  it("streams conversational answers immediately", () => {
    const chunk = { type: "text-delta", delta: "Cedar-41" };
    expect(new PreToolStreamBuffer(true).accept(chunk)).toEqual([chunk]);
  });
});
