import assert from "node:assert/strict";
import { createAgentToolQueue } from "./agent-tool-queue.ts";

const enqueue = createAgentToolQueue();
const observed: string[] = [];
let release!: () => void;
const gate = new Promise<void>((resolve) => {
  release = resolve;
});
const write = enqueue(async () => {
  observed.push("write:start");
  await gate;
  observed.push("write:failed");
  throw new Error("Write failed");
});
const verify = enqueue(async () => {
  observed.push("verify");
  return true;
});
await Promise.resolve();
assert.deepEqual(observed, ["write:start"]);
release();
await assert.rejects(write, /Write failed/);
assert.equal(await verify, true);
assert.deepEqual(observed, ["write:start", "write:failed", "verify"]);
console.log("Agent tool queue ordering and failure recovery checks passed");
