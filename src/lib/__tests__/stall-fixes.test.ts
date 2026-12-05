// Stall fixes (2026-12-05): a Max run reached 126 stages with all tasks
// done, then went silent with no finish message, no preview, and Mission
// Control showing "0/0 steps". Root causes, each proven in code:
//   (1) the queued drain started no keeper chain, so a killed worker
//       request orphaned the run silently (route module: parse check +
//       live test only, like midrun Fixes B/C);
//   (2) the final audit could not see a missing planned file (script.js);
//   (3) the mid-run preview refresh scanned for tool-write_file parts
//       the background run never streams;
//   (4) ?diag=1 was dropped when creating a project;
//   (5) Mission Control counted only tool steps, never timeline stages;
//   (6) probes never recorded failKind "dead".
import { describe, expect, it } from "vitest";
import { newlyTouchedFiles } from "../agent-message-parts";
import { runProjectChecks } from "../project-checks.server";
import { hasDiagFlag, diagSearchValue } from "../diag-flag";
import { collectActivity, activityStepTotals, type AnyPart } from "../../components/agent/activity";
import { describeAiError, isUnknownModelFailure, toFailKind } from "../ai-errors";
import { selectBestProvider } from "../best-provider.server";

describe("newlyTouchedFiles (Fix 3: mid-run preview refresh signal)", () => {
  it("returns only paths that were not in the previous snapshot", () => {
    expect(newlyTouchedFiles([], ["index.html"])).toEqual(["index.html"]);
    expect(newlyTouchedFiles(["index.html"], ["index.html", "styles.css"])).toEqual([
      "styles.css",
    ]);
    expect(newlyTouchedFiles(["index.html", "styles.css"], ["index.html", "styles.css"])).toEqual(
      [],
    );
  });

  it("is tolerant of nulls, non-strings and duplicates", () => {
    expect(newlyTouchedFiles(null, undefined)).toEqual([]);
    expect(newlyTouchedFiles(undefined, ["a", null, "a", 42, "b"] as unknown as string[])).toEqual([
      "a",
      "b",
    ]);
    expect(newlyTouchedFiles(["a"], ["a"])).toEqual([]);
  });
});

describe("runProjectChecks missing local assets (Fix 2: script.js hole)", () => {
  const indexWithScript = (script = "script.js") =>
    `<!doctype html><html><head><title>T</title><meta name="viewport" content="width=device-width"></head><body><script src="${script}"></script></body></html>`;

  it("fails when index.html references a script.js that was never written", () => {
    const report = runProjectChecks([
      { path: "index.html", content: indexWithScript() },
      { path: "styles.css", content: "body { color: red; }" },
    ]);
    expect(report.ok).toBe(false);
    expect(report.issues.some((i) => i.message.includes("script.js"))).toBe(true);
  });

  it("passes when the referenced file exists in the set", () => {
    const report = runProjectChecks([
      { path: "index.html", content: indexWithScript() },
      { path: "script.js", content: "console.log('hi');" },
    ]);
    expect(report.ok).toBe(true);
    expect(report.issues).toEqual([]);
  });

  it("ignores external URLs, data URIs and fragments", () => {
    const html = `<!doctype html><html><head><title>T</title><meta name="viewport" content="width=device-width"></head><body><script src="https://cdn.example.com/x.js"></script><img src="data:image/png;base64,AAA"><a href="#top">top</a></body></html>`;
    const report = runProjectChecks([{ path: "index.html", content: html }]);
    expect(report.ok).toBe(true);
  });

  it("flags an absolute /path whose file is missing — it 404s on the preview, which serves the file set at root", () => {
    // 2026-12-05 clean-finish fix: absolute /paths now resolve against the
    // project root instead of being ignored (the old test asserted they were
    // skipped). A missing /favicon.svg is a real broken asset on the preview.
    const html = `<!doctype html><html><head><title>T</title><meta name="viewport" content="width=device-width"></head><body><img src="/favicon.svg"></body></html>`;
    const report = runProjectChecks([{ path: "index.html", content: html }]);
    expect(report.ok).toBe(false);
    expect(report.issues.some((i) => i.message.includes("favicon.svg"))).toBe(true);
  });

  it("passes an absolute /path whose file exists in the set", () => {
    const html = `<!doctype html><html><head><title>T</title><meta name="viewport" content="width=device-width"></head><body><img src="/favicon.svg"></body></html>`;
    const report = runProjectChecks([
      { path: "index.html", content: html },
      { path: "favicon.svg", content: "<svg></svg>" },
    ]);
    expect(report.ok).toBe(true);
    expect(report.issues).toEqual([]);
  });

  it("resolves relative paths against the referencing file's directory", () => {
    const html = `<!doctype html><html><head><title>T</title><meta name="viewport" content="width=device-width"></head><body><img src="../assets/logo.png"></body></html>`;
    const missing = runProjectChecks([
      { path: "pages/index.html", content: html },
      { path: "assets/logo.png", content: "" },
    ]);
    expect(missing.ok).toBe(true);
    const stillMissing = runProjectChecks([{ path: "pages/index.html", content: html }]);
    expect(stillMissing.ok).toBe(false);
    expect(stillMissing.issues.some((i) => i.message.includes("logo.png"))).toBe(true);
  });

  it("flags a missing url() asset in a stylesheet", () => {
    const report = runProjectChecks([
      { path: "styles.css", content: "body { background: url(bg.png); }" },
    ]);
    expect(report.ok).toBe(false);
    expect(report.issues.some((i) => i.message.includes("bg.png"))).toBe(true);
  });

  it("flags a missing linked stylesheet", () => {
    const html = `<!doctype html><html><head><title>T</title><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="styles.css"></head><body></body></html>`;
    const report = runProjectChecks([{ path: "index.html", content: html }]);
    expect(report.ok).toBe(false);
    expect(report.issues.some((i) => i.message.includes("styles.css"))).toBe(true);
  });
});

describe("diag flag helpers (Fix 4: ?diag=1 survives project creation)", () => {
  it("detects ?diag=1 and nothing else", () => {
    expect(hasDiagFlag("?diag=1")).toBe(true);
    expect(hasDiagFlag("?fresh=true&diag=1")).toBe(true);
    expect(hasDiagFlag("?diag=0")).toBe(false);
    expect(hasDiagFlag("?fresh=true")).toBe(false);
    expect(hasDiagFlag("")).toBe(false);
    expect(hasDiagFlag("not a query")).toBe(false);
  });

  it("returns true only when diagnostics are on", () => {
    expect(diagSearchValue("?diag=1")).toBe(true);
    expect(diagSearchValue("?fresh=true")).toBe(undefined);
  });
});

describe("activityStepTotals (Fix 5: Mission Control 0/0 steps)", () => {
  it("counts timeline stages when no tool steps exist", () => {
    const activity = collectActivity(
      [
        { type: "reasoning", text: "Reviewing" },
        { type: "data-timeline", entries: ["✓ Files written", "→ Running checks"] },
      ] as AnyPart[],
      true,
    );
    expect(activity.steps).toHaveLength(0);
    expect(activity.timelineEntries).toHaveLength(2);
    expect(activityStepTotals(activity)).toEqual({ done: 2, total: 2 });
  });

  it("adds timeline stages on top of real tool steps", () => {
    const activity = collectActivity(
      [
        { type: "tool-write_file", state: "output-available", toolCallId: "1", output: { written: true } },
        { type: "data-timeline", entries: ["→ Reading file"] },
      ] as AnyPart[],
      true,
    );
    expect(activityStepTotals(activity)).toEqual({ done: 2, total: 2 });
  });

  it("is zero for a genuinely fresh run", () => {
    expect(activityStepTotals(collectActivity([], true))).toEqual({ done: 0, total: 0 });
  });
});

describe("probe failKind (Fix 6: probes record 'dead')", () => {
  // The exact classification probeAllProviders applies to a failed probe
  // error string (probeAllProviders itself needs Supabase, so the pure
  // classification is tested here).
  const probeFailKind = (error: string) =>
    isUnknownModelFailure(error) ? "dead" : toFailKind(describeAiError(error).kind, error);

  it("classifies an unknown-model probe error as dead", () => {
    const err = "Failed after 3 attempts. Last error: unknown model 'foo' does not exist";
    expect(describeAiError(err).kind).toBe("model");
    expect(probeFailKind(err)).toBe("dead");
  });

  it("classifies a bare 404 probe error as dead", () => {
    // A probe stores only the message string (no status object), so a bare
    // "404 Not Found" never reaches kind "model" in describeAiError — the
    // isUnknownModelFailure-first check is what catches it.
    expect(describeAiError("404 Not Found: the model was not found").kind).toBe("unknown");
    expect(probeFailKind("404 Not Found: the model was not found")).toBe("dead");
  });

  it("does not call a plain 400 a dead model", () => {
    const err = "400 Bad Request: the request is too large";
    expect(probeFailKind(err)).toBe("request");
  });

  it("a dead record is excluded from selection for 24h", () => {
    const now = Date.now();
    const candidates = [
      { id: "dead-one", configured: true, supportsStructuredOutputs: true, coolingDown: false },
      { id: "alive-one", configured: true, supportsStructuredOutputs: true, coolingDown: false },
    ];
    const health = {
      "dead-one": { ok: false, ms: 10, at: now - 60_000, failKind: "dead" as const },
      "alive-one": { ok: true, ms: 10, at: now - 60_000 },
    };
    const sel = selectBestProvider({ routeClass: "build", candidates, health, now });
    expect(sel.best).toBe("alive-one");
    expect(sel.ranked.find((c) => c.id === "dead-one")?.selectable).toBe(false);
    expect(sel.attempts).not.toContain("dead-one");
  });
});
