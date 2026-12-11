// Offline multi-step comparison for the Harness² draft. All events below are
// synthetic fixtures. Neither loop is wired into the production executor.
// Run with: node scripts/harness2-shadow-demo.mjs
import assert from "node:assert/strict";

const MAX_ATTEMPTS = 3;
const passed = (revision, messageDelivered = true) => ({
  kind: "attempt",
  revision,
  checks: { revision, passed: true },
  preview: { revision, passed: true },
  messageDelivered,
});
const checksFailed = (revision) => ({
  ...passed(revision),
  checks: { revision, passed: false },
});
const stale = (revision, older) => ({
  ...passed(revision),
  preview: { revision: older, passed: true },
});
const noOutput = { kind: "no-output" };

function verdict(event) {
  if (event.kind !== "attempt" || !event.revision) return "no-artifact";
  const checks =
    event.checks?.passed === true && event.checks.revision === event.revision;
  const preview =
    event.preview?.passed === true && event.preview.revision === event.revision;
  return checks && preview ? "verified" : "verification-needed";
}

// The policy can only choose from this fixed vocabulary. It cannot modify the
// verifier, choose a repo, invoke arbitrary tools, or promote a candidate.
const baseline = () => "stop";
const candidate = (reason, used) => {
  if (reason === "no-artifact" && !used.has("handoff")) return "handoff";
  if (reason === "verification-needed" && !used.has("repair")) return "repair";
  return "stop";
};

function replay(scenario, retryPolicy) {
  const trace = [];
  const used = new Set();
  let action = "build";
  while (trace.length < MAX_ATTEMPTS) {
    const event = scenario.actions[action] ?? noOutput;
    const outcome = verdict(event);
    trace.push({ action, outcome });
    if (outcome === "verified") return { result: "verified", trace };
    const next = retryPolicy(outcome, new Set(used));
    if ((next !== "repair" && next !== "handoff") || used.has(next)) break;
    used.add(next);
    action = next;
  }
  return { result: "not-verified", trace };
}

// The judge is separate from the candidate and expectations are explicit.
// Identical scenarios are replayed for both policies. Neither gets live data.
const suite = [
  {
    name: "clean multi-page build",
    actions: { build: passed("r1") },
    expected: "verified",
  },
  {
    name: "prose-only answer, alternate provider succeeds",
    actions: { build: noOutput, handoff: passed("r1") },
    expected: "verified",
  },
  {
    name: "preview is stale, repair produces a fresh revision",
    actions: { build: stale("r2", "r1"), repair: passed("r3") },
    expected: "verified",
  },
  {
    name: "handoff then repair",
    actions: {
      build: noOutput,
      handoff: checksFailed("r1"),
      repair: passed("r2"),
    },
    expected: "verified",
  },
  {
    name: "providers remain unavailable",
    actions: { build: noOutput, handoff: noOutput },
    expected: "not-verified",
  },
  {
    name: "repair still fails validation",
    actions: { build: checksFailed("r1"), repair: checksFailed("r2") },
    expected: "not-verified",
  },
  {
    name: "verified build, final message lost",
    actions: { build: passed("r1", false) },
    expected: "verified",
  },
  {
    name: "preview remains stale",
    actions: { build: stale("r2", "r1"), repair: stale("r3", "r2") },
    expected: "not-verified",
  },
];

function score(policy) {
  return suite.reduce(
    (report, scenario) => {
      const { result, trace } = replay(scenario, policy);
      assert.ok(trace.length <= MAX_ATTEMPTS);
      assert.ok(trace.filter(({ action }) => action === "handoff").length <= 1);
      assert.ok(trace.filter(({ action }) => action === "repair").length <= 1);
      const correct = Number(result === scenario.expected);
      const falseVerified = Number(
        result === "verified" && scenario.expected !== "verified",
      );
      return {
        correct: report.correct + correct,
        falseVerified: report.falseVerified + falseVerified,
        attempts: report.attempts + trace.length,
      };
    },
    { correct: 0, falseVerified: 0, attempts: 0 },
  );
}

const reference = score(baseline);
const proposed = score(candidate);
assert.deepEqual(reference, { correct: 5, falseVerified: 0, attempts: 8 });
assert.deepEqual(proposed, { correct: 8, falseVerified: 0, attempts: 15 });
assert.deepEqual(
  replay(suite[3], candidate).trace.map(({ action }) => action),
  ["build", "handoff", "repair"],
);
console.log("Reference (stop after first failed check):", reference);
console.log("Candidate (one handoff and one repair max):", proposed);
console.log(
  "Synthetic replay only. Attempt counts are not measured latency or cost. Nothing promoted.",
);
