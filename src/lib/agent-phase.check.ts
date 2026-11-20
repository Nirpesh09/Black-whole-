import assert from "node:assert/strict";
import { latestAgentPhase, missionPhaseLabel, readAgentPhase } from "./agent-phase.ts";

const phase = { phase: "plan", ts: 100 };
const verification = { phase: "verify", ts: 110 };
assert.deepEqual(latestAgentPhase(undefined, phase), phase);
assert.deepEqual(latestAgentPhase(phase, verification), verification);
assert.deepEqual(latestAgentPhase(verification, phase), verification);
for (const invalid of [
  null,
  {},
  { phase: "constructor", ts: 120 },
  { phase: "verify", ts: Infinity },
]) {
  assert.equal(readAgentPhase(invalid), undefined);
  assert.deepEqual(latestAgentPhase(phase, invalid), phase);
}
const storedProgress = JSON.parse(
  JSON.stringify({ agentPhase: latestAgentPhase(phase, verification) }),
);
assert.deepEqual(readAgentPhase(storedProgress.agentPhase), verification);
assert.equal(readAgentPhase(undefined), undefined);
assert.equal(missionPhaseLabel("deploy"), "Preparing preview");
console.log("Agent phase checks passed");
