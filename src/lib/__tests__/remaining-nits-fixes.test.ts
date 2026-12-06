import { describe, expect, it } from "vitest";
import {
  activityStepTotals,
  collectActivity,
  collectFiles,
  hasUnresolvedErrors,
  unresolvedErrorSteps,
  verificationFamily,
  type Activity,
  type ActivityStep,
  type AnyPart,
} from "@/components/agent/activity";

// 2026-12-06 Max live test (workspace ccb00cc8): the run finished cleanly
// — all 7 tasks closed, final checks 0 errors, preview verified — yet
// Mission Control said "Finished with issues" at 50/61 steps, "3 files"
// (Files panel listed 4), issue count "3". Four nits, two with provable
// code causes (Q1, Q4); Q2 (final-report drift) and Q3 (hero SVG overlap)
// are model output with no code gap — see the report, no fix invented.

function step(key: string, status: ActivityStep["status"], kind: ActivityStep["kind"] = "step"): ActivityStep {
  return { key, label: key, status, kind };
}

function dataStepPart(id: string, status: ActivityStep["status"]): AnyPart {
  return { type: "data-step", data: { id, label: id, status, phase: "verify" } };
}

function toolFilesPart(
  tool: string,
  toolCallId: string,
  files: { path: string; bytes: number }[],
  state = "output-available",
): AnyPart {
  return { type: `tool-${tool}`, toolCallId, state, output: { files } };
}

function activity(steps: ActivityStep[], timelineEntries: string[] = []): Activity {
  return { steps, timelineEntries } as Activity;
}

// ─── Q1: the header file count ─────────────────────────────────────────────

describe("remaining-nits Q1: Mission Control file count", () => {
  it("dedupes files build_website reports on every call (whole set per call)", () => {
    const parts: AnyPart[] = [
      toolFilesPart("build_website", "c1", [
        { path: "index.html", bytes: 100 },
        { path: "styles.css", bytes: 50 },
        { path: "script.js", bytes: 40 },
      ]),
      toolFilesPart("build_website", "c2", [
        { path: "index.html", bytes: 110 },
        { path: "styles.css", bytes: 50 },
        { path: "script.js", bytes: 40 },
      ]),
    ];
    const a = collectActivity(parts, false);
    expect(a.files.map((f) => f.path)).toEqual(["index.html", "styles.css", "script.js"]);
    // Latest write wins for the size.
    expect(a.files.find((f) => f.path === "index.html")?.bytes).toBe(110);
  });

  it("counts a file written by write_file once its output carries `files`", () => {
    // write_file used to return no `files` array at all (build-chat.ts),
    // so og-image.svg written that way never reached activity.files.
    const parts: AnyPart[] = [
      toolFilesPart("write_file", "c1", [{ path: "og-image.svg", bytes: 2069 }]),
    ];
    expect(collectActivity(parts, false).files).toEqual([{ path: "og-image.svg", bytes: 2069 }]);
  });

  it("collectFiles merges files across messages' parts, latest bytes win", () => {
    const msgA: AnyPart[] = [
      toolFilesPart("build_website", "c1", [{ path: "index.html", bytes: 100 }]),
    ];
    const msgB: AnyPart[] = [
      toolFilesPart("write_file", "c2", [
        { path: "index.html", bytes: 200 },
        { path: "styles.css", bytes: 60 },
      ]),
    ];
    const merged = collectFiles([...msgA, ...msgB]);
    expect(merged.map((f) => f.path)).toEqual(["index.html", "styles.css"]);
    expect(merged.find((f) => f.path === "index.html")?.bytes).toBe(200);
  });

  it("the 15:48 shape: build_website 3 files + write_file og-image.svg = 4", () => {
    const parts: AnyPart[] = [
      toolFilesPart("build_website", "c1", [
        { path: "index.html", bytes: 14000 },
        { path: "styles.css", bytes: 10000 },
        { path: "script.js", bytes: 3000 },
      ]),
      toolFilesPart("write_file", "c2", [{ path: "og-image.svg", bytes: 2069 }]),
    ];
    const a = collectActivity(parts, false);
    expect(a.files).toHaveLength(4);
    expect(a.files.map((f) => f.path)).toEqual([
      "index.html",
      "styles.css",
      "script.js",
      "og-image.svg",
    ]);
  });
});

// ─── Q4: a recovered preview timeout ───────────────────────────────────────

describe("remaining-nits Q4: preview verification family", () => {
  it("maps <runId>-preview steps to the preview family", () => {
    expect(verificationFamily(step("step:a1b2c3d4-preview", "error"))).toBe("preview");
    expect(verificationFamily(step("step:e5f6a7b8-preview", "done"))).toBe("preview");
    // Even an all-digits run id: the "-preview" suffix is the identity,
    // not a timestamp to strip.
    expect(verificationFamily(step("step:12345678-preview", "error"))).toBe("preview");
  });

  it("resolves an unavailable preview superseded by a later ready one", () => {
    const steps = [
      step("step:a1b2c3d4-preview", "error"),
      step("step:e5f6a7b8-preview", "done"),
    ];
    expect(unresolvedErrorSteps(steps)).toEqual([]);
    expect(hasUnresolvedErrors(steps)).toBe(false);
    expect(activityStepTotals(activity(steps))).toEqual({ done: 2, total: 2 });
  });

  it("a preview that never recovers stays an issue", () => {
    const steps = [step("step:a1b2c3d4-preview", "error")];
    expect(unresolvedErrorSteps(steps)).toHaveLength(1);
    expect(hasUnresolvedErrors(steps)).toBe(true);
    expect(activityStepTotals(activity(steps))).toEqual({ done: 0, total: 1 });
  });

  it("pass-then-fail preview stays unresolved", () => {
    const steps = [
      step("step:a1b2c3d4-preview", "done"),
      step("step:e5f6a7b8-preview", "error"),
    ];
    expect(unresolvedErrorSteps(steps)).toHaveLength(1);
    expect(hasUnresolvedErrors(steps)).toBe(true);
  });

  it("image-gen, dev-server and patch failures never resolve via a preview", () => {
    const steps = [
      step("step:img-a1b2c3d4", "error"),
      step("step:dev-9f2e71ab", "error"),
      step("step:a1b2c3d4-patch", "error"),
      step("step:a1b2c3d4-preview", "error"),
      step("step:e5f6a7b8-preview", "done"),
    ];
    // Only the preview error clears: the image was never generated, the
    // dev server never answered, and the rejected edit never applied.
    const unresolved = unresolvedErrorSteps(steps);
    expect(unresolved.map((s) => s.key)).toEqual([
      "step:img-a1b2c3d4",
      "step:dev-9f2e71ab",
      "step:a1b2c3d4-patch",
    ]);
    // A preview success must not clear a different check either.
    const cross = [
      step("step:checks-1765000000000", "error"),
      step("step:e5f6a7b8-preview", "done"),
    ];
    expect(unresolvedErrorSteps(cross)).toHaveLength(1);
  });

  it("the 15:48 shape: verify errors resolve, preview resolves, img + patch stay", () => {
    const parts: AnyPart[] = [
      dataStepPart("checks-1765000000000", "error"),
      dataStepPart("checks-1765000001000", "error"),
      dataStepPart("checks-1765000002000", "done"),
      dataStepPart("verify-audit-1765000003000", "error"),
      dataStepPart("verify-audit-1765000004000", "done"),
      dataStepPart("img-a1b2c3d4", "error"),
      dataStepPart("a1b2c3d4-preview", "error"),
      dataStepPart("e5f6a7b8-preview", "done"),
      dataStepPart("a1b2c3d4-patch", "error"),
    ];
    const a = collectActivity(parts, false);
    const unresolved = unresolvedErrorSteps(a.steps);
    expect(unresolved.map((s) => s.key)).toEqual(["step:img-a1b2c3d4", "step:a1b2c3d4-patch"]);
    expect(hasUnresolvedErrors(a.steps)).toBe(true);
    // 9 steps, 2 still unresolved: the 4 superseded errors count as done.
    expect(activityStepTotals(a)).toEqual({ done: 7, total: 9 });
  });
});
