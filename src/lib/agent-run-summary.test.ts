import assert from "node:assert/strict";
import { test } from "node:test";
import {
  summaryFromParts,
  summaryVerdict,
  type RunSummary,
} from "./agent-run-summary.ts";

function run(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    durationMs: 1000,
    tasks: [{ title: "Build the page", status: "completed" }],
    filesChanged: [{ path: "src/App.tsx", status: "modified", added: 2, removed: 1 }],
    added: 0,
    modified: 1,
    removed: 0,
    projectFiles: [{ path: "src/App.tsx", bytes: 100 }],
    commandsRun: 1,
    commandsSucceeded: 1,
    commandsFailed: 0,
    failedCommands: [],
    checksOk: true,
    checksSummary: "Build passed",
    repairRoundsUsed: 0,
    preview: { ready: true, url: "https://preview.example.test", httpStatus: 200 },
    machine: null,
    ...overrides,
  };
}

// Characterization: preserve the existing public result shape and failure reasons.
test("a verified run with a ready preview completes", () => {
  assert.deepEqual(summaryVerdict(run()), {
    ok: true,
    label: "Run complete",
    reasons: [],
  });
});

test("a verified non-web task does not require a preview", () => {
  assert.equal(summaryVerdict(run({ preview: null })).ok, true);
});

test("failed checks remain visible", () => {
  assert.deepEqual(summaryVerdict(run({ checksOk: false })).reasons, [
    "verification reported errors",
  ]);
});

test("non-zero command exits remain visible even after passing checks", () => {
  const verdict = summaryVerdict(run({ commandsFailed: 1, commandsSucceeded: 0 }));
  assert.equal(verdict.ok, false);
  assert.ok(verdict.reasons.includes("1 command exited non-zero"));
});

for (const status of ["pending", "running"]) {
  test(`an unfinished ${status} task prevents completion`, () => {
    const verdict = summaryVerdict(run({ tasks: [{ title: "Build", status }] }));
    assert.equal(verdict.ok, false);
    assert.ok(verdict.reasons.includes("1 task never finished"));
  });
}

test("a run without file changes or executed commands is not complete", () => {
  const verdict = summaryVerdict(
    run({ filesChanged: [], commandsRun: 0, commandsSucceeded: 0 }),
  );
  assert.equal(verdict.ok, false);
  assert.ok(verdict.reasons.includes("no files were written and no commands ran"));
});

test("the latest streamed summary wins without carrying forward an old pass", () => {
  const summary = summaryFromParts([
    { type: "data-summary", data: run() },
    { type: "text", text: "Working" },
    { type: "data-summary", data: { commandsRun: 1 } },
  ]);
  assert.ok(summary);
  assert.equal(summary.checksOk, null);
  assert.equal(summary.preview, null);
  assert.deepEqual(summary.filesChanged, []);
});

test("no summary is returned before a summary event arrives", () => {
  assert.equal(summaryFromParts([{ type: "text", text: "Working" }]), null);
});

// Regression: absence of evidence must not be presented as verified success.
test("missing verification prevents a successful verdict", () => {
  const verdict = summaryVerdict(run({ checksOk: null }));
  assert.equal(verdict.ok, false);
  assert.equal(verdict.label, "Completed with issues");
  assert.ok(verdict.reasons.includes("verification was not completed"));
});

test("omitted verification in a streamed summary cannot become success", () => {
  const summary = summaryFromParts([
    { type: "data-summary", data: { commandsRun: 1, commandsSucceeded: 1 } },
  ]);
  assert.ok(summary);
  assert.equal(summaryVerdict(summary).ok, false);
});

test("a reported preview that is not ready prevents completion", () => {
  const verdict = summaryVerdict(
    run({ preview: { ready: false, url: null, error: "Server did not start" } }),
  );
  assert.equal(verdict.ok, false);
  assert.ok(verdict.reasons.includes("live preview could not be verified"));
});

for (const url of [null, "", "   "]) {
  test(`a ready preview without a usable URL (${JSON.stringify(url)}) is not verified`, () => {
    const verdict = summaryVerdict(run({ preview: { ready: true, url } }));
    assert.equal(verdict.ok, false);
    assert.ok(verdict.reasons.includes("live preview could not be verified"));
  });
}

test("an unready preview remains unverified even when it has a URL", () => {
  const verdict = summaryVerdict(
    run({ preview: { ready: false, url: "https://preview.example.test" } }),
  );
  assert.equal(verdict.ok, false);
});

test("verification and preview failures are both reported", () => {
  const verdict = summaryVerdict(
    run({ checksOk: false, preview: { ready: false, url: null } }),
  );
  assert.deepEqual(verdict.reasons, [
    "verification reported errors",
    "live preview could not be verified",
  ]);
});
