import assert from "node:assert/strict";
import { test } from "node:test";
import { scorePairedPilot } from "./harness2-paired-score.mjs";

const fp = "1".repeat(64);
const limits = { attempts: 3, elapsedMs: 2000, totalTokens: 400 };
const run = (checks) => ({
  environment: "isolated-qa",
  seedFingerprint: fp,
  promptFingerprint: fp,
  toolsetFingerprint: fp,
  providerFingerprint: fp,
  attempts: 1,
  elapsedMs: 1000,
  totalTokens: 100,
  claimedVerified: false,
  checks,
});
function fixtures() {
  const workshop = {
    "pages-linked": true,
    "language-switch": true,
    "filter-changes-visible-results": true,
  };
  const form = { "invalid-blocked": true, "valid-confirmed": true, "no-network-submit": true };
  const edit = { "requested-behavior": true, "untouched-page-still-works": true };
  return [
    {
      id: "workshop-filter",
      baseline: run({ ...workshop, "language-switch": false }),
      candidate: run(workshop),
    },
    { id: "local-form", baseline: run(form), candidate: run(form) },
    { id: "seeded-edit", baseline: run(edit), candidate: run(edit) },
  ];
}
test("improvement qualifies only for review", () => {
  const r = scorePairedPilot(fixtures(), limits);
  assert.equal(r.reviewEligible, true);
  assert.equal(r.totals.candidate.passed, 3);
  assert.equal(r.totals.baseline.passed, 2);
});
test("different provider makes the comparison invalid", () => {
  const p = fixtures();
  p[0].candidate.providerFingerprint = "2".repeat(64);
  assert.equal(scorePairedPilot(p, limits).reason, "conditions-do-not-match");
});
test("missing browser assertion cannot count as passing", () => {
  const p = fixtures();
  delete p[1].candidate.checks["no-network-submit"];
  assert.equal(scorePairedPilot(p, limits).reason, "required-independent-check-missing");
});
test("unverified or production contexts and budget overruns are rejected", () => {
  const p = fixtures();
  p[0].candidate.environment = "live";
  assert.equal(scorePairedPilot(p, limits).comparable, false);
  p[0].candidate.environment = "isolated-qa";
  p[0].candidate.attempts = 4;
  assert.equal(scorePairedPilot(p, limits).comparable, false);
});
test("false success and increases in measured time or tokens block review", () => {
  const p = fixtures();
  p[1].candidate.checks["no-network-submit"] = false;
  p[1].candidate.claimedVerified = true;
  assert.equal(scorePairedPilot(p, limits).totals.candidate.falseVerified, 1);
  assert.equal(scorePairedPilot(p, limits).reviewEligible, false);
  for (const key of ["elapsedMs", "totalTokens"]) {
    const slower = fixtures();
    slower[0].candidate[key]++;
    assert.equal(scorePairedPilot(slower, limits).reviewEligible, false);
  }
});
