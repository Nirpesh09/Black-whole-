// Offline QA only. The independent evaluator reports observations; this policy
// returns retry hints, never verification, credentials, tool calls or promotion.
const schemaKeys = ["handoffOnNoArtifact", "repairOnFailedValidation", "version"];
const limit = 512;

export function parseCandidatePolicy(source) {
  if (typeof source !== "string" || source.length === 0 || source.length > limit) {
    throw new TypeError("Candidate must be a small JSON document");
  }
  const policy = JSON.parse(source);
  if (
    policy === null ||
    typeof policy !== "object" ||
    Array.isArray(policy) ||
    Object.keys(policy).length !== schemaKeys.length ||
    !schemaKeys.every((key) => Object.hasOwn(policy, key)) ||
    policy.version !== 1 ||
    typeof policy.handoffOnNoArtifact !== "boolean" ||
    typeof policy.repairOnFailedValidation !== "boolean"
  ) {
    throw new TypeError("Candidate contains unsupported settings");
  }
  return Object.freeze({
    version: 1,
    handoffOnNoArtifact: policy.handoffOnNoArtifact,
    repairOnFailedValidation: policy.repairOnFailedValidation,
  });
}

export function createRetryTrial(source) {
  const policy = parseCandidatePolicy(source);
  let usedHandoff = false;
  let usedRepair = false;
  let closed = false;

  return function afterAttempt(observation) {
    if (closed) return "stop";
    if (observation === "no-artifact" && policy.handoffOnNoArtifact && !usedHandoff) {
      usedHandoff = true;
      return "handoff";
    }
    if (observation === "verification-needed" && policy.repairOnFailedValidation && !usedRepair) {
      usedRepair = true;
      return "repair";
    }
    // This also stops for verified, exhausted or malformed observations. Even
    // a permitted retry is advisory: the executor still enforces its budget.
    closed = true;
    return "stop";
  };
}
