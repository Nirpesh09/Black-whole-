import { describe, expect, it } from "vitest";
import { rawFailureText, retryRawSuffix } from "../ai-errors";
import { evidenceFilesChanged, isLoopFinishedRun } from "../agent-build-completion";
import { extractClaimedFiles, missingClaimedFiles } from "../task-file-claims";

// ─── Q2: rawFailureText must survive SDK wrapping and empty errors ─────────
describe("rawFailureText (final-message fix)", () => {
  it("unwraps a RetryError whose top-level message is empty", () => {
    const inner = new Error("inner provider boom");
    const wrapped = new Error("");
    (wrapped as unknown as Record<string, unknown>).lastError = inner;
    // The old top-level-only read returned "" here, so failDetail was ""
    // and every downstream gate dropped the raw cause.
    expect(rawFailureText(wrapped)).toBe("inner provider boom");
  });

  it("walks a cause chain to the innermost text", () => {
    const deep = new Error("deep cause text");
    const mid = new Error("mid");
    (mid as unknown as Record<string, unknown>).cause = deep;
    const outer = new Error("");
    (outer as unknown as Record<string, unknown>).cause = mid;
    expect(rawFailureText(outer)).toBe("mid deep cause text");
  });

  it("still joins responseBody with the message for a plain APICallError", () => {
    const err = new Error("request failed");
    (err as unknown as Record<string, unknown>).responseBody =
      '{"status":400,"error":"bad request"}';
    expect(rawFailureText(err)).toBe('{"status":400,"error":"bad request"} request failed');
  });

  it("names the shape instead of going silently empty", () => {
    expect(rawFailureText(new Error(""))).toBe("stream failed: Error with no message");
    expect(rawFailureText(null)).toBe("stream failed with a null error");
    expect(rawFailureText("")).toBe("stream failed with an empty error string");
  });

  it("keeps the plain-Error and string behaviour", () => {
    expect(rawFailureText(new Error("boom"))).toBe("boom");
    expect(rawFailureText("plain string")).toBe("plain string");
  });
});

// ─── Q2: retry timeline lines carry the raw detail ──────────────────────────
describe("retryRawSuffix", () => {
  it("is empty when there is no raw detail", () => {
    expect(retryRawSuffix(null)).toBe("");
    expect(retryRawSuffix(undefined)).toBe("");
    expect(retryRawSuffix("")).toBe("");
    expect(retryRawSuffix("   ")).toBe("");
  });

  it("appends the sanitized raw detail when present", () => {
    expect(retryRawSuffix("maximum context length is 24000 tokens")).toBe(
      " — raw: maximum context length is 24000 tokens",
    );
  });

  it("caps the raw detail at 160 chars", () => {
    const out = retryRawSuffix("y".repeat(500));
    expect(out.startsWith(" — raw: ")).toBe(true);
    expect(out.length).toBeLessThanOrEqual(" — raw: ".length + 160);
  });
});

// ─── Q1: the loop-level finish (tasks closed / work on disk) ────────────────
describe("isLoopFinishedRun", () => {
  const done = [{ status: "done" }, { status: "done" }];
  const open = [{ status: "done" }, { status: "pending" }];

  it("finishes when every task is closed and files were touched", () => {
    expect(isLoopFinishedRun({ tasks: done, filesTouched: 3, continuationRounds: 0 })).toBe(true);
  });

  it("never finishes when the run touched no files", () => {
    expect(isLoopFinishedRun({ tasks: done, filesTouched: 0, continuationRounds: 0 })).toBe(false);
    expect(isLoopFinishedRun({ tasks: [], filesTouched: 0, continuationRounds: 5 })).toBe(false);
  });

  it("finishes on work-on-disk after a nudge even with tasks still open", () => {
    expect(isLoopFinishedRun({ tasks: open, filesTouched: 3, continuationRounds: 1 })).toBe(true);
    expect(isLoopFinishedRun({ tasks: [], filesTouched: 3, continuationRounds: 1 })).toBe(true);
  });

  it("does not finish on work-on-disk before any nudge round", () => {
    expect(isLoopFinishedRun({ tasks: open, filesTouched: 3, continuationRounds: 0 })).toBe(false);
  });
});

// ─── Q1: filesChanged evidence falls back to files touched ──────────────────
describe("evidenceFilesChanged", () => {
  it("prefers the summary's own filesChanged when non-empty", () => {
    const summary = [{ path: "index.html", status: "added" }];
    expect(evidenceFilesChanged(summary, new Set(["styles.css"]))).toEqual(summary);
  });

  it("falls back to the run's touched files when the summary changed nothing", () => {
    expect(evidenceFilesChanged([], new Set(["index.html", "styles.css"]))).toEqual([
      { path: "index.html" },
      { path: "styles.css" },
    ]);
    expect(evidenceFilesChanged(null, ["a.js"])).toEqual([{ path: "a.js" }]);
    expect(evidenceFilesChanged(undefined, [])).toEqual([]);
  });

  it("is empty only when neither source has files", () => {
    expect(evidenceFilesChanged([], new Set())).toEqual([]);
  });
});

// ─── Q3: task titles that claim files ───────────────────────────────────────
describe("extractClaimedFiles", () => {
  it("extracts a filename from a task title", () => {
    expect(extractClaimedFiles("Write script.js interactions")).toEqual(["script.js"]);
  });

  it("extracts several files, including paths", () => {
    expect(extractClaimedFiles("Add src/components/Hero.tsx and styles.css")).toEqual([
      "src/components/Hero.tsx",
      "styles.css",
    ]);
    expect(extractClaimedFiles("Write index.html, styles.css, script.js and og-image.svg")).toEqual([
      "index.html",
      "styles.css",
      "script.js",
      "og-image.svg",
    ]);
  });

  it("ignores version numbers, domains and prose", () => {
    expect(extractClaimedFiles("Fix the v2.0 release")).toEqual([]);
    expect(extractClaimedFiles("Check example.com for reference")).toEqual([]);
    expect(extractClaimedFiles("Research the best scooters")).toEqual([]);
  });
});

describe("missingClaimedFiles", () => {
  const tasks = [
    { title: "Write script.js interactions", status: "done" },
    { title: "Write index.html structure", status: "done" },
    { title: "Write styles.css", status: "pending" },
  ];

  it("reports a done task's claimed file that does not exist (the live case)", () => {
    expect(missingClaimedFiles(tasks, ["index.html", "styles.css"])).toEqual([
      { file: "script.js", task: "Write script.js interactions" },
    ]);
  });

  it("does not report claims that exist, by exact path or basename", () => {
    expect(missingClaimedFiles(tasks, ["index.html", "src/script.js"])).toEqual([]);
    expect(missingClaimedFiles(tasks, ["index.html", "script.js", "styles.css"])).toEqual([]);
  });

  it("ignores non-done tasks", () => {
    // styles.css is claimed by a pending task only — not missing yet.
    expect(missingClaimedFiles(tasks, ["index.html"])).toEqual([
      { file: "script.js", task: "Write script.js interactions" },
    ]);
  });
});
