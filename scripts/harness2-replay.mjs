// Offline, synthetic baseline for Black Whole's Normal Agent harness.
// No provider calls, network access, project writes, or runtime integration.
// Run with: node scripts/harness2-replay.mjs
import assert from "node:assert/strict";

const isFreshPass = ({ verdict, revision }, currentRevision) =>
  verdict === "passed" && revision === currentRevision;

// These are candidate policies, not snapshots of the production implementation.
const candidates = [
  {
    id: "message-only",
    outcome: ({ modelSaidDone }) =>
      modelSaidDone ? "verified" : "not-verified",
  },
  {
    id: "artifact-only",
    outcome: ({ artifact }) =>
      artifact === "written" ? "verified" : "not-verified",
  },
  {
    id: "current-evidence",
    outcome: ({ artifact, checks, preview, currentRevision }) => {
      if (artifact !== "written" || !currentRevision) return "not-verified";
      return isFreshPass(checks, currentRevision) &&
        isFreshPass(preview, currentRevision)
        ? "verified"
        : "not-verified";
    },
  },
];

const observed = (verdict, revision = "r2") => ({ verdict, revision });
const fresh = {
  artifact: "written",
  checks: observed("passed"),
  preview: observed("passed"),
  currentRevision: "r2",
  modelSaidDone: true,
};
const fixtures = [
  ["all evidence on current revision", "verified", fresh],
  [
    "provider returned prose only",
    "not-verified",
    {
      ...fresh,
      artifact: "none",
      checks: observed("not-run"),
      preview: observed("not-run"),
    },
  ],
  [
    "partial files, preview did not open",
    "not-verified",
    { ...fresh, preview: observed("failed") },
  ],
  [
    "checks ran against previous revision",
    "not-verified",
    { ...fresh, checks: observed("passed", "r1") },
  ],
  [
    "preview ran against previous revision",
    "not-verified",
    { ...fresh, preview: observed("passed", "r1") },
  ],
  [
    "checks did not run",
    "not-verified",
    { ...fresh, checks: observed("not-run") },
  ],
  [
    "preview did not run",
    "not-verified",
    { ...fresh, preview: observed("not-run") },
  ],
  [
    "verification succeeded but final reply was dropped",
    "verified",
    { ...fresh, modelSaidDone: false },
  ],
  [
    "unknown current revision",
    "not-verified",
    { ...fresh, currentRevision: "" },
  ],
];

const probe = ({ id, outcome }) => {
  const results = fixtures.map(([name, expected, input]) => {
    const actual = outcome(input);
    return { name, expected, actual };
  });
  return {
    id,
    correct: results.filter(({ expected, actual }) => expected === actual)
      .length,
    falseVerified: results.filter(
      ({ expected, actual }) =>
        expected === "not-verified" && actual === "verified",
    ).length,
    results,
  };
};

// Compare candidates using fixed fixtures. The top policy isn't promoted
// unless it has zero false success claims and meets every expected result.
const results = candidates
  .map(probe)
  .sort((a, b) => a.falseVerified - b.falseVerified || b.correct - a.correct);
const winner = results.find(
  (result) => result.falseVerified === 0 && result.correct === fixtures.length,
);
assert.equal(winner?.id, "current-evidence");
assert.equal(results.find(({ id }) => id === "message-only")?.falseVerified, 7);
assert.equal(
  results.find(({ id }) => id === "artifact-only")?.falseVerified,
  6,
);

for (const { id, correct, falseVerified } of results) {
  console.log(
    `${id}: ${correct}/${fixtures.length} matched; ${falseVerified} false verified`,
  );
}
console.log(`Offline replay selected ${winner.id}; no policy was deployed.`);
