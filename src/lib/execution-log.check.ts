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

const tasks = {
  type: "data-tasks",
  data: {
    tasks: [
      { title: "Write greeting", status: "pending", note: "omit this note" },
      { title: "Write greeting", status: "running" },
      { title: "Run checks", status: "pending" },
    ],
  },
};
const review = {
  type: "data-team-review",
  data: {
    id: "verification",
    status: "running",
    label: "Ignore override",
    detail: "omit this report",
  },
};
let assignments = recordExecutionEvent([], tasks, 1);
assignments = recordExecutionEvent(assignments, review, 2);
assignments = readExecutionLog(JSON.parse(JSON.stringify(assignments)));
assert.equal(assignments.length, 4);
assert.notEqual(assignments[0].id, assignments[1].id);
assert.deepEqual(recordExecutionEvent(assignments, tasks, 3), assignments);
assignments = recordExecutionEvent(
  assignments,
  {
    ...tasks,
    data: {
      tasks: [
        { title: "Run checks", status: "running" },
        { title: "Write greeting", status: "done" },
        { title: "Write greeting", status: "skipped" },
      ],
    },
  },
  4,
);
assignments = recordExecutionEvent(
  assignments,
  { ...review, data: { id: "verification", status: "error" } },
  5,
);
assert.equal(assignments.length, 4);
assert.equal(assignments[0].status, "done");
assert.equal(assignments[1].status, "skipped");
assert.equal(assignments[2].status, "running");
assert.deepEqual(assignments[3], {
  kind: "specialist",
  id: "verification",
  title: "Verification",
  status: "failed",
  startedAt: 2,
  endedAt: 5,
});
assert.doesNotMatch(JSON.stringify(assignments), /omit this|Ignore override/);
assert.deepEqual(
  recordExecutionEvent(assignments, { ...review, data: { id: "unknown", status: "done" } }, 6),
  assignments,
);
console.log("Task and specialist execution log checks passed");

for (const failure of [{ exitCode: 1 }, { error: "File not found" }]) {
  assert.equal(recordExecutionEvent(running, { ...output, output: failure }, 105)[0].status, "failed");
}
