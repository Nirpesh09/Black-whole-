import assert from "node:assert/strict";
import { test } from "node:test";
import { runPairedPilot } from "./harness2-paired-controller.mjs";

const checksById = {
  "workshop-filter": {
    "pages-linked": true,
    "language-switch": true,
    "filter-changes-visible-results": true,
  },
  "local-form": { "invalid-blocked": true, "valid-confirmed": true, "no-network-submit": true },
  "seeded-edit": { "requested-behavior": true, "untouched-page-still-works": true },
};
const workloads = () =>
  Object.keys(checksById).map((id) => ({
    id,
    prompt: "Synthetic QA " + id,
    seedManifest: "fixture seed " + id,
    toolsetManifest: "fixed tools",
    providerManifest: "fixed provider",
  }));
const limits = { attempts: 3, elapsedMs: 3000, totalTokens: 400 };
const execute = async ({ variant, workload }) => ({
  artifactRef: variant + "/" + workload.id,
  attempts: 1,
  totalTokens: 100,
});
const inspect = async ({ artifactRef, workloadId }) => ({
  claimedVerified: false,
  checks: {
    ...checksById[workloadId],
    ...(artifactRef === "baseline/workshop-filter" ? { "language-switch": false } : {}),
  },
});

test("both arms reuse frozen inputs, with distinct artifacts and an independent inspector", async () => {
  const launch = [];
  const r = await runPairedPilot({
    workloads: workloads(),
    limits,
    inspectArtifact: inspect,
    executor: async (request) => {
      launch.push(request);
      return execute(request);
    },
  });
  assert.deepEqual(
    launch.map(({ variant }) => variant),
    ["baseline", "candidate", "candidate", "baseline", "baseline", "candidate"],
  );
  assert.equal(launch[0].workload, launch[1].workload);
  assert.equal(Object.isFrozen(launch[0].workload), true);
  assert.equal(Object.isFrozen(launch[0].budget), true);
  assert.equal(r.totals.baseline.passed, 2);
  assert.equal(r.totals.candidate.passed, 3);
  assert.equal("prompt" in r || "artifactRef" in r, false);
});

test("does not start an executor for duplicate workloads or an invalid budget", async () => {
  const ws = workloads();
  ws[1].id = ws[0].id;
  await assert.rejects(
    runPairedPilot({ workloads: ws, limits, executor: execute, inspectArtifact: inspect }),
    /exactly once/,
  );
  await assert.rejects(
    runPairedPilot({
      workloads: workloads(),
      limits: { ...limits, attempts: 0 },
      executor: execute,
      inspectArtifact: inspect,
    }),
    /positive safe integer/,
  );
});

test("rejects reuse of an artifact and metered overruns", async () => {
  const base = { workloads: workloads(), limits, inspectArtifact: inspect };
  await assert.rejects(
    runPairedPilot({
      ...base,
      executor: async () => ({ artifactRef: "same", attempts: 1, totalTokens: 1 }),
    }),
    /distinct private artifact/,
  );
  await assert.rejects(
    runPairedPilot({
      ...base,
      executor: async () => ({ artifactRef: "run", attempts: 4, totalTokens: 1 }),
    }),
    /exceeded pilot limits/,
  );
});

test("a candidate cannot substitute its own check results", async () => {
  const r = await runPairedPilot({
    workloads: workloads(),
    limits,
    executor: async (request) => ({
      ...(await execute(request)),
      checks: { forged: true },
      claimedVerified: true,
    }),
    inspectArtifact: async (request) =>
      request.workloadId === "local-form"
        ? { claimedVerified: true, checks: {} }
        : inspect(request),
  });
  assert.equal(r.comparable, false);
  assert.equal(r.reason, "required-independent-check-missing");
});
