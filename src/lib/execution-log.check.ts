import assert from "node:assert/strict";
import { readExecutionLog, recordExecutionEvent } from "./execution-log.ts";

const start = { type: "tool-input-available", toolCallId: "call-1", toolName: "run_checks" };
const output = {
  type: "tool-output-available",
  toolCallId: "call-1",
  output: { ok: false, detail: "private" },
};
const running = recordExecutionEvent([], start, 100);
assert.equal(recordExecutionEvent(running, start, 101), running);
const resumed = readExecutionLog(JSON.parse(JSON.stringify(running)));
const finished = recordExecutionEvent(resumed, output, 102);
assert.deepEqual(finished, [
  { id: "call-1", tool: "run_checks", status: "failed", startedAt: 100, endedAt: 102 },
]);
assert.equal(recordExecutionEvent(finished, output, 103), finished);
assert.equal(recordExecutionEvent(finished, start, 104), finished);
assert.deepEqual(readExecutionLog([...running, ...finished]), finished);
assert.deepEqual(readExecutionLog(undefined), []);
assert.deepEqual(
  recordExecutionEvent([], { ...start, toolName: "sensitive command example" }, 105),
  [],
);
assert.deepEqual(recordExecutionEvent([], output, 105), []);
assert.equal(
  recordExecutionEvent(running, { ...output, type: "tool-output-denied" }, 105)[0].status,
  "denied",
);
assert.equal(
  recordExecutionEvent(running, { ...output, type: "tool-output-error" }, 105)[0].status,
  "failed",
);
assert.equal(
  recordExecutionEvent(running, { ...output, output: { ok: true } }, 105)[0].status,
  "returned",
);

let capped = recordExecutionEvent([], start, 100);
for (let i = 2; i <= 100; i++) {
  capped = recordExecutionEvent(capped, { ...start, toolCallId: `call-${i}` }, 105);
}
assert.equal(capped.length, 60);
assert.equal(capped[0].id, "call-41");
assert.equal(capped.at(-1)?.id, "call-100");
console.log("Execution log replay, redaction, and retention checks passed");
