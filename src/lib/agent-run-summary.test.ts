import assert from "node:assert/strict";
import { test } from "node:test";
import { isUsablePreviewUrl, summaryFromParts, summaryVerdict, type RunSummary } from "./agent-run-summary.ts";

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

test("a verified run with a ready preview completes", () => {
  assert.deepEqual(summaryVerdict(run()), { ok: true, label: "Run complete", reasons: [] });
});

test("a verified non-web task does not require a preview", () => {
  assert.equal(summaryVerdict(run({ preview: null })).ok, true);
});

test("failed checks remain visible", () => {
  assert.deepEqual(summaryVerdict(run({ checksOk: false })).reasons, ["verification reported errors"]);
});

test("missing verification prevents a successful verdict", () => {
  const verdict = summaryVerdict(run({ checksOk: null }));
  assert.equal(verdict.ok, false);
  assert.ok(verdict.reasons.includes("verification was not completed"));
});

test("non-zero command exits and unfinished tasks remain visible", () => {
  const verdict = summaryVerdict(
    run({ commandsFailed: 1, commandsSucceeded: 0, tasks: [{ title: "Build", status: "running" }] }),
  );
  assert.ok(verdict.reasons.includes("1 command exited non-zero"));
  assert.ok(verdict.reasons.includes("1 task never finished"));
});

test("a run without file changes or executed commands is not complete", () => {
  const verdict = summaryVerdict(run({ filesChanged: [], commandsRun: 0, commandsSucceeded: 0 }));
  assert.ok(verdict.reasons.includes("no files were written and no commands ran"));
});

test("a reported preview must be ready and use an absolute HTTP(S) URL", () => {
  for (const preview of [
    { ready: false, url: "https://preview.example.test" },
    { ready: true, url: null },
    { ready: true, url: "javascript:alert(1)" },
    { ready: true, url: "not-a-url" },
  ]) {
    assert.ok(summaryVerdict(run({ preview })).reasons.includes("live preview could not be verified"));
  }
});

test("preview URL validation accepts HTTP(S) and rejects unsafe or malformed schemes", () => {
  assert.equal(isUsablePreviewUrl("https://preview.example.test"), true);
  assert.equal(isUsablePreviewUrl("http://localhost:5173"), true);
  for (const value of [null, "", "   ", "javascript:alert(1)", "ftp://example.test", "not-a-url"]) {
    assert.equal(isUsablePreviewUrl(value), false);
  }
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
  assert.equal(summaryVerdict(summary).ok, false);
});

test("no summary is returned before a summary event arrives", () => {
  assert.equal(summaryFromParts([{ type: "text", text: "Working" }]), null);
});
