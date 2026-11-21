import assert from "node:assert/strict";
import { countFailedCheck, readFailedChecks, MAX_FAILED_CHECKS } from "./agent-repair-budget.ts";

for (const invalid of [null, undefined, -1, NaN, Infinity, "2", 1.5]) {
  assert.equal(readFailedChecks(invalid), 0);
}
let saved = countFailedCheck(0, true);
assert.equal(saved, 1);
saved = countFailedCheck(JSON.parse(JSON.stringify(saved)), true);
assert.equal(saved, 2);
assert.equal(countFailedCheck(saved, false), 2);
assert.equal(countFailedCheck(saved, true), MAX_FAILED_CHECKS);
assert.equal(countFailedCheck(MAX_FAILED_CHECKS, true), MAX_FAILED_CHECKS);
console.log("Repair budget validation, resume, passing rechecks and exhaustion passed");
