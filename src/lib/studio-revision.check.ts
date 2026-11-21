import assert from "node:assert/strict";
import { studioRevision } from "./studio-revision";
import { studioRunId } from "./studio-turn";
const source = [
  { path: "a", content: "page" },
  { path: "b", content: "form" },
];
const revision = await studioRevision(source);
assert.equal(revision, await studioRevision([...source].reverse()));
assert.notEqual(revision, await studioRevision([{ ...source[0], content: "edit" }, source[1]]));
assert.notEqual(revision, await studioRevision([{ ...source[0], path: "c" }, source[1]]));
const key = await studioRunId("user", "project", "turn");
assert.equal(key, await studioRunId("user", "project", "turn"));
for (const args of [
  ["another", "project", "turn"],
  ["user", "another", "turn"],
  ["user", "project", "another"],
] as const)
  assert.notEqual(key, await studioRunId(args[0], args[1], args[2]));
