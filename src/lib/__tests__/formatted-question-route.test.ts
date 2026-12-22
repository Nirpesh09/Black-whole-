import { readFileSync } from "node:fs";
import { ScriptTarget, transpileModule } from "typescript";
import { describe, expect, it } from "vitest";

// Exercise the actual deterministic classifier without loading real providers.
const source = readFileSync("src/lib/ai-router.server.ts", "utf8");
const start = source.indexOf("const BUILD_VERBS =");
const end = source.indexOf("// Cooldowns —", start);
const block = source
  .slice(start, end)
  .replace("export function classifyRoute", "function classifyRoute");
const classifyRoute = new Function(
  "isFableModelId",
  transpileModule(block, { compilerOptions: { target: ScriptTarget.ES2022 } }).outputText +
    "\nreturn classifyRoute;",
)(() => false) as (ctx: { prompt: string; priorTurns: number; hasFiles?: boolean }) => string;

describe("formatted follow-up questions", () => {
  it.each([
    "What mnemonic did I ask you to remember earlier? Reply with only the mnemonic.",
    "What was the previous title? Answer in one sentence.",
    "When did we finish? Respond briefly.",
  ])("routes as an ask: %s", (prompt) => {
    expect(classifyRoute({ prompt, priorTurns: 2 })).toBe("ask");
  });
  it.each([
    "Can you build the counter? Reply with only the completed result.",
    "Can you fix the button? Answer briefly.",
    "What is the title? Then create a landing page.",
    "Open a website and read the heading.",
  ])("still routes work as work: %s", (prompt) => {
    expect(classifyRoute({ prompt, priorTurns: 2, hasFiles: true })).not.toBe("ask");
  });
});
