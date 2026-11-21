import assert from "node:assert/strict";
import { canRevealNormalPreview } from "./normal-preview-state.ts";
import type { MissionRunOutcome } from "./mission-run-state";

// A saved passing check from an older round cannot reveal a stopped or failed run.
for (const outcome of [
  null,
  "failed",
  "cancelled",
  "awaiting_approval",
] as Array<MissionRunOutcome | null>) {
  assert.equal(canRevealNormalPreview(outcome, true), false);
}
for (const check of [undefined, null, false, "true"]) {
  assert.equal(canRevealNormalPreview("completed", check), false);
}
assert.equal(canRevealNormalPreview("completed", true), true);
console.log("Normal preview completion and verification gates passed");
