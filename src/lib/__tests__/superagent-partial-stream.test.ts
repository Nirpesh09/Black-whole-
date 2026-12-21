import { readFileSync } from "node:fs";
import { createUIMessageStream, type UIMessageChunk } from "ai";
import { ScriptTarget, transpileModule } from "typescript";
import { describe, expect, it, vi } from "vitest";
import { ProviderCheckpoint, PreToolStreamBuffer } from "../provider-failover";

// Execute the route's actual forwarding/failure block with deterministic
// provider streams. No network, account changes, or inference charges.
const source = readFileSync("src/routes/api/superagent-chat.ts", "utf8");
const start = source.indexOf("                let sawText = false;");
const end = source.indexOf("                // Fable (Ultra) spend:", start);
if (start < 0 || end < 0) throw new Error("Superagent stream block not found");
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
const executeBlock = new AsyncFunction(
  "result",
  "writer",
  "fablePicked",
  "fableFailureAnswer",
  "state",
  "checkpoint",
  "useBestProvider",
  "streamGate",
  `let sentStart = false;
   let toolCalls = 0;
   let hasVisibleText = false;
   let lastRawStreamError = null;
   let lastStreamErrorMessage = null;
   let superagentOutcome = "ok";
   const candidate = "auto-test";
   const isFableModelId = () => false;
   const describeAiError = () => ({ message: "The AI service is unavailable." });
   const writeFailureAnswer = (text) => {
     const id = "fable-failure-answer";
     writer.write({ type: "text-start", id });
     writer.write({ type: "text-delta", id, delta: text });
     writer.write({ type: "text-end", id });
   };
   try { ${transpileModule(source.slice(start, end), { compilerOptions: { target: ScriptTarget.ES2022 } }).outputText} }
   finally { state.outcome = superagentOutcome; }`,
);

async function runProvider(
  partial: boolean,
  throws: boolean,
  useBestProvider = false,
  needsTools = false,
) {
  const state = { outcome: "ok" };
  const fableFailureAnswer = vi.fn();
  const result = {
    async *toUIMessageStream({ onError }: { onError: (error: unknown) => string }) {
      yield { type: "start", messageId: "reply" };
      if (partial) {
        yield { type: "text-start", id: "answer" };
        yield { type: "text-delta", id: "answer", delta: "Partial answer" };
      }
      if (throws) throw new Error("provider timeout");
      yield { type: "error", errorText: onError(new Error("provider failed")) };
    },
  };
  const stream = createUIMessageStream({
    execute: async ({ writer }) =>
      executeBlock(
        result,
        writer,
        false,
        fableFailureAnswer,
        state,
        new ProviderCheckpoint(),
        useBestProvider,
        new PreToolStreamBuffer<UIMessageChunk>(!needsTools),
      ),
    onError: () => "Terminal failure",
  });
  const chunks: UIMessageChunk[] = [];
  const reader = stream.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const text = chunks
    .filter((c) => c.type === "text-delta")
    .map((c) => c.delta)
    .join("");
  return { chunks, text, state, fableFailureAnswer };
}

describe("Superagent partial-output recovery", () => {
  it.each([false, true])(
    "preserves partial output and surfaces a terminal notice (throws=%s)",
    async (throws) => {
      const { chunks, text, state, fableFailureAnswer } = await runProvider(true, throws);
      expect(text).toContain("Partial answer");
      expect(text).toContain("interrupted and may be incomplete");
      expect(text).toContain("Please retry");
      expect(chunks.filter((c) => c.type === "text-start")).toHaveLength(2);
      expect(chunks.filter((c) => c.type === "error")).toHaveLength(0);
      expect(state.outcome).toBe("failed");
      expect(fableFailureAnswer).not.toHaveBeenCalled();
    },
  );

  it("preserves partial Auto output while handing the failure to the fallback loop", async () => {
    const { chunks, text } = await runProvider(true, true, true);
    expect(text).toBe("Partial answer");
    expect(chunks.filter((c) => c.type === "error")).toHaveLength(1);
  });

  it("does not publish provisional prose from a work candidate without a tool", async () => {
    const { chunks, text } = await runProvider(true, true, true, true);
    expect(text).toBe("");
    expect(chunks.filter((c) => c.type === "error")).toHaveLength(1);
  });

  it("keeps failures before text eligible for the existing candidate fallback", async () => {
    const { chunks, text, state } = await runProvider(false, false);
    expect(text).toBe("");
    expect(chunks.filter((c) => c.type === "error")).toHaveLength(1);
    expect(state.outcome).toBe("ok");
  });
});
