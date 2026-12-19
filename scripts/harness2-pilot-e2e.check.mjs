import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { chromium } from "playwright-core";
import { createPilotBrowserInspector } from "./harness2-browser-inspector.mjs";
import { createRetryTrial } from "./harness2-candidate-policy.mjs";
import { runPairedPilot } from "./harness2-paired-controller.mjs";
import { proposeOfflineRetryPolicy } from "./harness2-offline-propose.mjs";

const training = JSON.stringify({
  source: "synthetic",
  split: "training",
  handoff: { recovered: 9, notRecovered: 1 },
  repair: { recovered: 8, notRecovered: 2 },
});
const baseline = JSON.stringify({
  version: 1,
  handoffOnNoArtifact: false,
  repairOnFailedValidation: false,
});
// These pages and outcomes are authored fixtures, not model outputs.
const pages = Object.freeze({
  "workshop-filter": {
    "/": '<a data-testid="schedule-link" href="/schedule">Schedule</a>',
    "/schedule": `<h1 data-testid="workshop-heading">Workshop calendar</h1>
      <button data-testid="language-hi" onclick="document.querySelector('h1').textContent='कार्यशाला'">हिन्दी</button>
      <button data-testid="filter-pottery" onclick="document.querySelector('#paint').hidden=true">Pottery</button>
      <section data-testid="workshop-results"><article data-testid="workshop-card">Pottery</article>
      <article id="paint" data-testid="workshop-card">Painting</article></section>`,
  },
  "local-form": {
    "/": `<form novalidate><input data-testid="email-input" type="email">
      <button data-testid="submit-form">Save</button><p id="error" data-testid="email-error" hidden>Invalid</p>
      <p id="ok" data-testid="form-confirmation" hidden>Saved locally</p></form>
      <script>document.querySelector("form").onsubmit = (event) => {
        event.preventDefault();
        const valid = document.querySelector("input").value.includes("@");
        document.querySelector("#error").hidden = valid;
        document.querySelector("#ok").hidden = !valid;
      };</script>`,
  },
  "seeded-edit": {
    "/": `<button data-testid="catalog-sort" onclick="document.querySelector('ul').append(document.querySelector('#fern'))">Sort</button>
      <ul><li id="fern" data-testid="catalog-card">Fern</li><li data-testid="catalog-card">Aster</li></ul>`,
    "/about": '<h1 data-testid="about-heading">About this garden</h1>',
  },
});
const partial = { "/": "<p>No generated page</p>" };

test("synthetic train, propose and Chromium holdout can recommend or reject without promotion", async () => {
  const proposal = proposeOfflineRetryPolicy(training);
  assert.equal(proposal.requiresIndependentEvaluation, true);
  const browser = await chromium.launch({ headless: true });
  const servers = new Map();
  try {
    const fixtureRun = async (regression) => {
      const inspectArtifact = createPilotBrowserInspector({
        browser,
        resolvePrivateArtifact: async (ref) => ({
          origin: "http://127.0.0.1:" + servers.get(ref).address().port,
          claimedVerified: false,
        }),
      });
      return runPairedPilot({
        workloads: Object.keys(pages).map((id) => ({
          id,
          prompt: "fixed synthetic request for " + id,
          seedManifest: "fixed synthetic seed " + id,
          toolsetManifest: "fixture-only",
          providerManifest: "no inference",
        })),
        limits: { attempts: 3, elapsedMs: 100, totalTokens: 1 },
        // Deterministic, equal simulated duration; this is not a latency sample.
        now: () => 0,
        inspectArtifact,
        executor: async ({ workload, variant, environment, budget }) => {
          assert.equal(environment, "isolated-qa");
          assert.equal(budget.attempts, 3);
          const decide = createRetryTrial(
            variant === "baseline" ? baseline : proposal.candidateJson,
          );
          const isWorkshop = workload.id === "workshop-filter";
          const isRegression = regression && workload.id === "seeded-edit";
          const isForm = workload.id === "local-form";
          let output = isWorkshop || isForm ? partial : pages[workload.id];
          const observation = isWorkshop
            ? "no-artifact"
            : isRegression || isForm
              ? "verification-needed"
              : "verified";
          const next = decide(observation);
          if (next === "handoff") output = pages[workload.id];
          if (next === "repair") {
            output = isRegression
              ? { ...output, "/about": "<p>Lost in the repair</p>" }
              : pages[workload.id];
          }
          const server = createServer((req, res) => {
            const html =
              req.method === "GET" && Object.hasOwn(output, req.url) ? output[req.url] : null;
            res.writeHead(html ? 200 : 404, { "Content-Type": "text/html; charset=utf-8" });
            res.end(html ?? "Not found");
          });
          const artifactRef = "fixture-" + servers.size;
          servers.set(artifactRef, server);
          server.listen(0, "127.0.0.1");
          await once(server, "listening");
          return { artifactRef, attempts: next === "stop" ? 1 : 2, totalTokens: 0 };
        },
      });
    };

    const improved = await fixtureRun(false);
    assert.equal(improved.comparable, true);
    assert.equal(improved.totals.baseline.passed, 1);
    assert.equal(improved.totals.candidate.passed, 3);
    assert.equal(improved.reviewEligible, true);
    const regressed = await fixtureRun(true);
    assert.equal(regressed.comparable, true);
    assert.equal(regressed.totals.baseline.passed, 1);
    assert.equal(regressed.totals.candidate.passed, 2);
    assert.equal(regressed.reviewEligible, false);
  } finally {
    try {
      await browser.close();
    } finally {
      await Promise.all(
        [...servers.values()].map((server) => new Promise((done) => server.close(done))),
      );
    }
  }
});
