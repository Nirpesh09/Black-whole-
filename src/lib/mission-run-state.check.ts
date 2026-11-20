import assert from "node:assert/strict";
import { isApprovalPlanResult, missionRunOutcome } from "./mission-run-state.ts";

const plan = { awaiting_approval: true, plan: { awaiting_approval: true } };
const progress = { awaitingApproval: isApprovalPlanResult(plan) };
assert.equal(missionRunOutcome("completed", progress), "awaiting_approval");
assert.equal(missionRunOutcome("running", progress), null);
assert.equal(missionRunOutcome("stopped", progress), "cancelled");
assert.equal(missionRunOutcome("failed", progress), "failed");
assert.equal(missionRunOutcome("completed", {}), "completed");
assert.equal(missionRunOutcome("completed", undefined), "completed");
assert.equal(missionRunOutcome("paused", progress), null);
assert.equal(isApprovalPlanResult({ awaiting_approval: true }), false);
assert.equal(isApprovalPlanResult({ plan: plan.plan, awaiting_approval: false }), false);
assert.equal(isApprovalPlanResult(null), false);
console.log("Mission run outcome checks passed");
