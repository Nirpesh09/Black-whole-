// Run with: bun src/lib/agent-learning.check.ts
import assert from "node:assert/strict";
import { detectTeachIntent, mustAsk, needsApproval, profileBlock } from "./agent-learning";

// Unapproved lessons are never used.
const block = profileBlock([
  { kind: "lesson", content: "secret guess", source: "agent", confidence: 0.4, approved: false },
  { kind: "rule", content: "never use purple", source: "user", confidence: 1, approved: true },
]);
assert.ok(block.includes("never use purple"));
assert.ok(!block.includes("secret guess"));
assert.equal(profileBlock([]), "");

// Low confidence forces a question.
assert.equal(mustAsk(0.3), true);
assert.equal(mustAsk(0.59), true);
assert.equal(mustAsk(0.6), false);
assert.equal(mustAsk(Number.NaN), true);

// User-taught items never wait; weak agent lessons do.
assert.equal(needsApproval("user", 0.1), false);
assert.equal(needsApproval("agent", 0.5), true);
assert.equal(needsApproval("agent", 0.9), false);

// Teaching phrases.
assert.deepEqual(detectTeachIntent("forget that I like blue"), { type: "forget", content: "I like blue" });
assert.equal(detectTeachIntent("always use rounded buttons")?.type, "remember");
assert.equal(detectTeachIntent("build me a shop"), null);

console.log("agent-learning: all checks passed");
