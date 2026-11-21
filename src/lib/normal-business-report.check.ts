import assert from "node:assert/strict";
import { armSkills, NORMAL_SKILLBOOK, SKILLBOOK } from "./agent-skillbook";
import { businessReport } from "./normal-business-report";
import { toolAllowed } from "./agent-tool-policy";

const input = { path: "data/orders.json", groupBy: "stage", idField: "orderId" };
const report = (content: string) => businessReport([{ path: input.path, content }], input);
const rows = [
  { stage: "new", orderId: "1", email: "private@example.com" },
  { stage: " new ", orderId: "1" },
  { stage: "__proto__", orderId: 1 },
  { stage: "", orderId: null },
];
const result = report(JSON.stringify(rows));
assert.equal(result.records, 4);
assert.equal(result.missingGroup, 1);
assert.equal(result.missingId, 1);
assert.equal(result.repeatedIds, 1);
assert.deepEqual(
  result.groups?.map(({ label, count }) => [label, count]),
  [
    ["new", 2],
    ["__proto__", 1],
  ],
);
assert.ok(!JSON.stringify(result).includes("private@example.com"));
assert.equal(report("[]").records, 0);
assert.equal(
  report(JSON.stringify(Array.from({ length: 21 }, (_, i) => ({ stage: i })))).omittedGroups,
  1,
);
for (const invalid of [
  "{",
  "{}",
  "[null]",
  "[[]]",
  " ".repeat(500001),
  JSON.stringify(Array(10001).fill({})),
])
  assert.ok(report(invalid).error);
assert.ok(businessReport([], input).error);
assert.ok(
  armSkills("Run a business report", 6, NORMAL_SKILLBOOK).some(
    (s) => s.id === "business-reporting",
  ),
);
assert.ok(!SKILLBOOK.some((s) => s.id === "business-reporting"));
assert.ok(
  toolAllowed("business_report", { intent: "real_action", planMode: true, canBuild: false }),
);
