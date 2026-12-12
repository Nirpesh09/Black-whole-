import assert from "node:assert/strict";
import { test } from "node:test";
import { createRetryTrial } from "./harness2-candidate-policy.mjs";
import { proposeOfflineRetryPolicy } from "./harness2-offline-propose.mjs";

const bucket = (recovered, notRecovered) => ({ recovered, notRecovered });
const summary = (overrides = {}) =>
  JSON.stringify({
    source: "synthetic",
    split: "training",
    handoff: bucket(7, 1),
    repair: bucket(1, 7),
    ...overrides,
  });

test("training counts change which single retry the proposed loop uses", () => {
  const a = proposeOfflineRetryPolicy(summary());
  assert.equal(a.requiresIndependentEvaluation, true);
  const fromA = createRetryTrial(a.candidateJson);
  assert.equal(fromA("no-artifact"), "handoff");
  assert.equal(fromA("verification-needed"), "stop");

  const b = proposeOfflineRetryPolicy(summary({ handoff: bucket(2, 6), repair: bucket(6, 2) }));
  assert.equal(b.requiresIndependentEvaluation, true);
  const fromB = createRetryTrial(b.candidateJson);
  assert.equal(fromB("verification-needed"), "repair");
  assert.equal(fromB("no-artifact"), "stop");
});

test("small or weak histories do not produce a policy", () => {
  assert.equal(
    proposeOfflineRetryPolicy(summary({ handoff: bucket(7, 0), repair: bucket(5, 3) })),
    null,
  );
  assert.equal(
    proposeOfflineRetryPolicy(summary({ handoff: bucket(0, 0), repair: bucket(0, 0) })),
    null,
  );
});

test("rejects holdout, live and identifier or text fields", () => {
  for (const data of [
    { split: "holdout" },
    { source: "opt-in-live" },
    { workspaceId: "fixture-id" },
    { conversation: "private content" },
    { repair: { ...bucket(6, 2), notes: "please change permissions" } },
  ]) {
    assert.throws(() => proposeOfflineRetryPolicy(summary(data)));
  }
});

test("rejects malformed counts without generating a policy", () => {
  for (const invalid of [
    bucket("6", 2),
    bucket(-1, 10),
    bucket(1.5, 2),
    bucket(100_001, 0),
    { recovered: 1 },
  ]) {
    assert.throws(() => proposeOfflineRetryPolicy(summary({ repair: invalid })));
  }
});
