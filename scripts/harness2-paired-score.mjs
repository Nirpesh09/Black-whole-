// Private paired pilot scoring. Call this only with records emitted by the
// independent test controller. Candidate-generated reports are not evidence.
// No file/network access, prompts, user data, credentials, or publication.
const workloadChecks = Object.freeze({
  "workshop-filter": ["pages-linked", "language-switch", "filter-changes-visible-results"],
  "local-form": ["invalid-blocked", "valid-confirmed", "no-network-submit"],
  "seeded-edit": ["requested-behavior", "untouched-page-still-works"],
});

export const PAIRED_PILOT_WORKLOAD_IDS = Object.freeze(Object.keys(workloadChecks));

const isInteger = (value) => Number.isSafeInteger(value) && value >= 0;
const isFingerprint = (value) => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const fields = [
  "seedFingerprint",
  "promptFingerprint",
  "toolsetFingerprint",
  "providerFingerprint",
];
const metrics = ["attempts", "elapsedMs", "totalTokens"];

const invalid = (reason) => ({ comparable: false, reviewEligible: false, reason });

export function scorePairedPilot(pairs, limits) {
  if (
    !Array.isArray(pairs) ||
    pairs.length !== PAIRED_PILOT_WORKLOAD_IDS.length ||
    metrics.some(
      (key) =>
        !isInteger(limits?.[key]) ||
        limits[key] === 0 ||
        limits[key] > Number.MAX_SAFE_INTEGER / pairs.length,
    )
  ) {
    return invalid("pilot-or-budget-incomplete");
  }

  const seen = new Set();
  const totals = {
    baseline: { passed: 0, falseVerified: 0, attempts: 0, elapsedMs: 0, totalTokens: 0 },
    candidate: { passed: 0, falseVerified: 0, attempts: 0, elapsedMs: 0, totalTokens: 0 },
  };

  for (const pair of pairs) {
    const id = pair?.id;
    if (typeof id !== "string" || !Object.hasOwn(workloadChecks, id) || seen.has(id))
      return invalid("unexpected-workload");
    seen.add(id);
    const { baseline, candidate } = pair;
    if (
      !baseline ||
      !candidate ||
      fields.some(
        (field) => !isFingerprint(baseline[field]) || baseline[field] !== candidate[field],
      )
    ) {
      return invalid("conditions-do-not-match");
    }
    for (const [key, run] of Object.entries({ baseline, candidate })) {
      if (
        run.environment !== "isolated-qa" ||
        typeof run.claimedVerified !== "boolean" ||
        metrics.some((metric) => !isInteger(run[metric]) || run[metric] > limits[metric])
      ) {
        return invalid("untrusted-or-out-of-budget-result");
      }
      const required = workloadChecks[id];
      if (required.some((check) => typeof run.checks?.[check] !== "boolean")) {
        return invalid("required-independent-check-missing");
      }
      const passed = required.every((check) => run.checks[check]);
      totals[key].passed += Number(passed);
      totals[key].falseVerified += Number(run.claimedVerified && !passed);
      for (const metric of metrics) totals[key][metric] += run[metric];
    }
  }

  // No automatic promotion. A review recommendation requires no false claims
  // or case regressions, more passes, and no higher measured time/token total.
  const noRegression = pairs.every(
    ({ id, baseline, candidate }) =>
      !workloadChecks[id].every((check) => baseline.checks[check]) ||
      workloadChecks[id].every((check) => candidate.checks[check]),
  );
  return {
    comparable: true,
    reviewEligible:
      noRegression &&
      totals.candidate.falseVerified === 0 &&
      totals.candidate.passed > totals.baseline.passed &&
      totals.candidate.elapsedMs <= totals.baseline.elapsedMs &&
      totals.candidate.totalTokens <= totals.baseline.totalTokens,
    totals,
  };
}
