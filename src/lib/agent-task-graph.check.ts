import assert from "node:assert/strict";
import {
  restoreTaskGraph,
  taskWriteBlocker,
  updateTaskGraph,
  type RunTask,
} from "./agent-task-graph.ts";
import { readExecutionLog, recordExecutionEvent } from "./execution-log.ts";

const base: RunTask[] = [
  { id: "build", title: "Implement settings", status: "pending", dependsOn: [] },
  { id: "check", title: "Verify settings", status: "pending", dependsOn: ["build"] },
];
assert.deepEqual(updateTaskGraph(base).tasks, base);
assert.match(
  updateTaskGraph([base[0], { ...base[1], status: "running" }]).error ?? "",
  /waiting for build/,
);
assert.match(
  updateTaskGraph([
    { ...base[0], status: "skipped" },
    { ...base[1], status: "done" },
  ]).error ?? "",
  /waiting/,
);
assert.match(updateTaskGraph([{ ...base[0], dependsOn: ["check"] }, base[1]]).error ?? "", /cycle/);
assert.match(updateTaskGraph([{ ...base[0], dependsOn: ["missing"] }]).error ?? "", /unknown/);
assert.match(updateTaskGraph([base[0], base[0]]).error ?? "", /unique/);
assert.match(updateTaskGraph([base[0]], base).error ?? "", /Retain/);
const restored = restoreTaskGraph(JSON.parse(JSON.stringify(base)));
const next = updateTaskGraph(
  [
    { ...base[0], title: "Implement project settings", status: "done" },
    { ...base[1], dependsOn: undefined, status: "running" },
  ],
  restored,
).tasks;
assert.deepEqual(next?.[1].dependsOn, ["build"]);
const oldTask = restoreTaskGraph([{ title: "Legacy task", status: "running" }]);
assert.equal(
  updateTaskGraph([{ title: "Legacy task", status: "done" }], oldTask).tasks?.[0].id,
  oldTask[0].id,
);

const initialLog = recordExecutionEvent([], { type: "data-tasks", data: { tasks: base } }, 1);
const blocked = initialLog.find((row) => row.id === "check");
assert.deepEqual(blocked?.kind && blocked.blockedBy, ["Implement settings"]);
const log = recordExecutionEvent(
  readExecutionLog(initialLog),
  { type: "data-tasks", data: { tasks: next } },
  2,
);
assert.equal(log.length, 2);
assert.equal(log[0].kind && log[0].title, "Implement project settings");
assert.equal(log[1].kind && log[1].blockedBy, undefined);
console.log("Agent task graph validation, resume and blocker checks passed");

assert.equal(taskWriteBlocker([]), null);
assert.match(taskWriteBlocker(base) ?? "", /exactly one/);
assert.equal(taskWriteBlocker(next ?? []), null);
