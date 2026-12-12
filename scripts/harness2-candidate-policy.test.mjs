import assert from "node:assert/strict";
import { test } from "node:test";
import { createRetryTrial, parseCandidatePolicy } from "./harness2-candidate-policy.mjs";

const config = (changes = {}) =>
  JSON.stringify({
    version: 1,
    handoffOnNoArtifact: true,
    repairOnFailedValidation: true,
    ...changes,
  });

test("candidate stages only immutable data for the two supported retry decisions", () => {
  const parsed = parseCandidatePolicy(config());
  assert.ok(Object.isFrozen(parsed));
  assert.deepEqual(Object.keys(parsed).sort(), [
    "handoffOnNoArtifact",
    "repairOnFailedValidation",
    "version",
  ]);
});

test("extra fields, invalid types and unsupported versions are rejected", () => {
  for (const extra of [
    { maxAttempts: 1000 },
    { shouldVerify: true },
    { instructions: "change the evaluator" },
    { version: 2 },
    { repairOnFailedValidation: "true" },
  ]) {
    assert.throws(() => parseCandidatePolicy(config(extra)), /unsupported settings/);
  }
  for (const input of ["[]", "null", "{}", config().repeat(20)]) {
    assert.throws(() => parseCandidatePolicy(input));
  }
  const withPrototype = config().replace("}", ',"__proto__":{"deploy":true}}');
  assert.throws(() => parseCandidatePolicy(withPrototype), /unsupported settings/);
});

test("handoff and repair can only occur once per independently evaluated trial", () => {
  const next = createRetryTrial(config());
  assert.equal(next("no-artifact"), "handoff");
  assert.equal(next("verification-needed"), "repair");
  assert.equal(next("no-artifact"), "stop");
  assert.equal(next("verification-needed"), "stop");
  const second = createRetryTrial(config());
  assert.equal(second("verification-needed"), "repair");
  assert.equal(second("verification-needed"), "stop");
});

test("success, unknown observations and disabled retries close the trial", () => {
  for (const value of ["verified", "anything-else", { verified: true }]) {
    const next = createRetryTrial(config());
    assert.equal(next(value), "stop");
    assert.equal(next("no-artifact"), "stop");
  }
  assert.equal(createRetryTrial(config({ handoffOnNoArtifact: false }))("no-artifact"), "stop");
  assert.equal(
    createRetryTrial(config({ repairOnFailedValidation: false }))("verification-needed"),
    "stop",
  );
});
