import { parseCandidatePolicy } from "./harness2-candidate-policy.mjs";

// Only a trusted offline harness supplies these synthetic training aggregates.
// Independent validation inputs never enter proposal generation. There is no
// conversation ingestion, repository scanning, network access or policy write.
const minimumTrials = 8;
const maximumTrials = 100_000;
const exactKeys = (value, keys) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));

function observedRecovery(bucket) {
  if (!exactKeys(bucket, ["recovered", "notRecovered"])) {
    throw new TypeError("Recovery statistics must contain counts only");
  }
  const { recovered, notRecovered } = bucket;
  const counts = [recovered, notRecovered];
  const total = recovered + notRecovered;
  if (
    counts.some((n) => !Number.isSafeInteger(n) || n < 0) ||
    !Number.isSafeInteger(total) ||
    total > maximumTrials
  ) {
    throw new RangeError("Invalid recovery counts");
  }
  // Transparent pilot heuristic, not a statistical claim or deployment gate.
  return total >= minimumTrials && recovered * 4 >= total * 3;
}

export function proposeOfflineRetryPolicy(summaryJson) {
  if (typeof summaryJson !== "string" || summaryJson.length === 0 || summaryJson.length > 512) {
    throw new TypeError("Supply a small JSON training summary");
  }
  const summary = JSON.parse(summaryJson);
  if (
    !exactKeys(summary, ["source", "split", "handoff", "repair"]) ||
    summary.source !== "synthetic" ||
    summary.split !== "training"
  ) {
    throw new TypeError("Only synthetic training aggregates may suggest a policy");
  }
  const handoffOnNoArtifact = observedRecovery(summary.handoff);
  const repairOnFailedValidation = observedRecovery(summary.repair);
  if (!handoffOnNoArtifact && !repairOnFailedValidation) return null;
  const candidateJson = JSON.stringify(
    parseCandidatePolicy(
      JSON.stringify({ version: 1, handoffOnNoArtifact, repairOnFailedValidation }),
    ),
  );
  return Object.freeze({ candidateJson, requiresIndependentEvaluation: true });
}
