import assert from "node:assert/strict";
import { isTerminalBuildReport } from "./agent-build-completion";

// A missing API key is a reported blocker, not a reason to repeat the run.
assert.equal(isTerminalBuildReport([{ status: "done" }, { status: "failed" }], null), true);
// Failed verification can be reported after the agent stops repairing.
assert.equal(isTerminalBuildReport([{ status: "done" }], false), true);
assert.equal(isTerminalBuildReport([], false), true);
// Actual unfinished tasks must still continue, even alongside a blocker.
assert.equal(isTerminalBuildReport([{ status: "pending" }, { status: "failed" }], false), false);
assert.equal(isTerminalBuildReport([{ status: "running" }], false), false);
// Missing verification and empty summaries are not terminal blocker reports.
assert.equal(isTerminalBuildReport([{ status: "done" }], null), false);
assert.equal(isTerminalBuildReport([], undefined), false);
assert.equal(isTerminalBuildReport([{ status: "skipped" }], true), false);
console.log("agent build completion checks passed");