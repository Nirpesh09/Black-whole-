import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { PAIRED_PILOT_WORKLOAD_IDS, scorePairedPilot } from "./harness2-paired-score.mjs";

// Offline controller boundary. These adapters must be trusted owner-owned code.
// The candidate never supplies the observation function, scope, or budget.
// The executor must enforce all caps in the isolated process, not just here.
const hash = (value) => createHash("sha256").update(value, "utf8").digest("hex");
const labels = ["baseline", "candidate"];
const metricNames = ["attempts", "elapsedMs", "totalTokens"];

function validateLimits(limits) {
  if (metricNames.some((key) => !Number.isSafeInteger(limits?.[key]) || limits[key] <= 0)) {
    throw new TypeError("Each pilot limit must be a positive safe integer");
  }
  return Object.freeze(Object.fromEntries(metricNames.map((key) => [key, limits[key]])));
}

function fixedInputs(workload) {
  const { id, prompt, seedManifest, toolsetManifest, providerManifest } = workload;
  const values = [prompt, seedManifest, toolsetManifest, providerManifest];
  if (values.some((value) => typeof value !== "string" || value.length === 0)) {
    throw new TypeError("Workloads need fixed, nonempty QA inputs");
  }
  return Object.freeze({ id, prompt, seedManifest, toolsetManifest, providerManifest });
}

// A trusted fixture may supply a deterministic clock. Never expose it to an arm.
export async function runPairedPilot({
  workloads,
  limits,
  executor,
  inspectArtifact,
  now = () => performance.now(),
}) {
  const cap = validateLimits(limits);
  const expected = new Set(PAIRED_PILOT_WORKLOAD_IDS);
  if (
    !Array.isArray(workloads) ||
    workloads.length !== expected.size ||
    !workloads.every((workload) => expected.delete(workload?.id))
  ) {
    throw new TypeError("Use the three independent QA workloads exactly once");
  }
  if (typeof executor !== "function" || typeof inspectArtifact !== "function") {
    throw new TypeError("The private executor and independent inspector are required");
  }

  // Materialize all inputs before awaiting: both arms of every pair must
  // receive the same immutable seed/prompt/tool/provider configuration.
  const inputs = workloads.map(fixedInputs);
  const pairs = [];
  // Reject accidental artifact reuse across arms or workloads. An adapter
  // must allocate a separate private artifact reference every time.
  const seenArtifacts = new Set();
  for (const [index, input] of inputs.entries()) {
    const pair = { id: input.id };
    // Alternate order to reduce first-run effects in the small pilot.
    const order = index % 2 === 0 ? labels : [...labels].reverse();
    for (const variant of order) {
      const runStarted = now();
      const result = await executor(
        Object.freeze({ variant, workload: input, budget: cap, environment: "isolated-qa" }),
      );
      const elapsedMs = Math.ceil(now() - runStarted);
      const { artifactRef } = result;
      if (
        typeof artifactRef !== "string" ||
        artifactRef.length === 0 ||
        seenArtifacts.has(artifactRef)
      ) {
        throw new Error("Each arm needs a distinct private artifact");
      }
      seenArtifacts.add(artifactRef);
      if (
        !Number.isSafeInteger(result.attempts) ||
        result.attempts < 0 ||
        result.attempts > cap.attempts ||
        !Number.isSafeInteger(result.totalTokens) ||
        result.totalTokens < 0 ||
        result.totalTokens > cap.totalTokens ||
        !Number.isSafeInteger(elapsedMs) ||
        elapsedMs < 0 ||
        elapsedMs > cap.elapsedMs
      ) {
        throw new Error("Executor reported missing usage or exceeded pilot limits");
      }
      const observation = await inspectArtifact(
        Object.freeze({ artifactRef, workloadId: input.id, environment: "isolated-qa" }),
      );
      pair[variant] = {
        environment: "isolated-qa",
        seedFingerprint: hash(input.seedManifest),
        promptFingerprint: hash(input.prompt),
        toolsetFingerprint: hash(input.toolsetManifest),
        providerFingerprint: hash(input.providerManifest),
        attempts: result.attempts,
        totalTokens: result.totalTokens,
        elapsedMs,
        claimedVerified: observation?.claimedVerified,
        checks: observation?.checks,
      };
    }
    pairs.push(pair);
  }

  // Return only aggregate scorer output, not prompts, artifact references, or reports.
  return scorePairedPilot(pairs, cap);
}
