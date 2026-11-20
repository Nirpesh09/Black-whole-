import { strict as assert } from "node:assert";
import { summaryFromParts, summaryVerdict } from "./agent-run-summary.ts";

const summary = summaryFromParts([
  {
    type: "data-summary",
    data: {
      filesChanged: [{ path: "index.html", status: "modified", added: 1, removed: 0 }],
      checksOk: true,
      tasks: [{ title: "Build", status: "done" }],
    },
  },
])!;
assert.equal(summaryVerdict(summary).ok, true);
assert.equal(summaryVerdict({ ...summary, checksOk: null }).ok, false);
assert.equal(summaryVerdict({ ...summary, checksOk: false }).ok, false);
assert.equal(summaryVerdict({ ...summary, preview: { ready: false, url: null } }).ok, false);
for (const status of ["pending", "running", "failed", "error", "blocked"]) {
  assert.equal(summaryVerdict({ ...summary, tasks: [{ title: "Build", status }] }).ok, false);
}
assert.equal(summaryVerdict({ ...summary, commandsFailed: 1 }).ok, false);
assert.equal(summaryFromParts([]), null);
console.log("Run summary regression checks passed");
