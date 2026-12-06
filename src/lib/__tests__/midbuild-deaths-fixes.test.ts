// Mid-build deaths (2026-12-06 Max live test, workspace 8ae0738e):
// the run wrote index.html, styles.css and script.js, then died on
// provider stream errors ("Agent chat failed") before any check ran —
// and settled failed with the build sitting on disk, tasks stuck at
// 1/5, and no raw error detail because ?diag=1 never survived into
// the workspace URL. The fixes: (A) a tool error the stream recovers
// from no longer poisons the whole attempt; (B) the fatal-to-retry
// gate covers the never-verified (null verdict) case; (D) the diag
// flag survives the home-page redirect and is never materialized as
// `diag=false` in the workspace URL. (C) is a prompt sentence in the
// drain's transient-retry preamble — not unit-testable here (the
// drain is a route module); it is verified by parse-check + live test.

import { describe, expect, it } from "vitest";
import { shouldApplyPendingStreamError, shouldRetryFatalMidRepair } from "../run-health";
import { isCompleteBuildRun, isEvidenceCompleteRun } from "../agent-build-completion";
import { diagValidatedValue, hasDiagFlag } from "../diag-flag";

describe("Fix A — a recovered tool error must not poison the attempt", () => {
  it("applies the pending error when the stream itself died (no finish part)", () => {
    expect(
      shouldApplyPendingStreamError({
        hasPendingError: true,
        streamFinished: false,
        streamAborted: false,
      }),
    ).toBe(true);
  });

  it("does NOT apply the pending error when the stream completed — the model already recovered from the tool error", () => {
    expect(
      shouldApplyPendingStreamError({
        hasPendingError: true,
        streamFinished: true,
        streamAborted: false,
      }),
    ).toBe(false);
  });

  it("does NOT apply when our own 600s abort fired (the abort path owns that case)", () => {
    expect(
      shouldApplyPendingStreamError({
        hasPendingError: true,
        streamFinished: false,
        streamAborted: true,
      }),
    ).toBe(false);
  });

  it("does NOT apply when no error was recorded at all", () => {
    expect(
      shouldApplyPendingStreamError({
        hasPendingError: false,
        streamFinished: false,
        streamAborted: false,
      }),
    ).toBe(false);
  });
});

describe("Fix B — the fatal-to-retry gate covers the never-verified run", () => {
  it("retries when files exist and the verdict is null (never verified)", () => {
    expect(shouldRetryFatalMidRepair({ hasFiles: true, checksOk: null })).toBe(true);
    expect(shouldRetryFatalMidRepair({ hasFiles: true, checksOk: undefined })).toBe(true);
  });

  it("still retries on a real failure and still does not retry on a pass", () => {
    expect(shouldRetryFatalMidRepair({ hasFiles: true, checksOk: false })).toBe(true);
    expect(shouldRetryFatalMidRepair({ hasFiles: true, checksOk: true })).toBe(false);
  });

  it("still never retries when nothing was written (Spider-Verse protection)", () => {
    expect(shouldRetryFatalMidRepair({ hasFiles: false, checksOk: false })).toBe(false);
    expect(shouldRetryFatalMidRepair({ hasFiles: false, checksOk: null })).toBe(false);
    expect(shouldRetryFatalMidRepair({ hasFiles: false, checksOk: undefined })).toBe(false);
  });

  it("retry stays distinct from finish: a null verdict can never complete the run", () => {
    // The 2026-12-06 run wrote 3 files with a null verdict. The gate
    // above lets it RETRY — but the finish rules must still refuse to
    // complete it, or the retry extension would be a finish loophole.
    const files = ["index.html", "styles.css", "script.js"];
    expect(
      isEvidenceCompleteRun({ checksOk: null, projectFiles: files, filesChanged: files }),
    ).toBe(false);
    expect(
      isCompleteBuildRun({
        tasks: [{ status: "done" }, { status: "done" }],
        checksOk: null,
        projectFiles: files,
      }),
    ).toBe(false);
    // And with a real pass, the same evidence DOES complete — the
    // distinction is the verdict, not the files.
    expect(
      isEvidenceCompleteRun({ checksOk: true, projectFiles: files, filesChanged: files }),
    ).toBe(true);
    expect(
      isCompleteBuildRun({
        tasks: [{ status: "done" }, { status: "done" }],
        checksOk: true,
        projectFiles: files,
      }),
    ).toBe(true);
  });
});

describe("Fix D — the diag flag survives and is never materialized as false", () => {
  it("diagValidatedValue returns true for the values validateSearch receives", () => {
    expect(diagValidatedValue(true)).toBe(true);
    expect(diagValidatedValue("1")).toBe(true);
    expect(diagValidatedValue("true")).toBe(true);
    expect(diagValidatedValue(" True ")).toBe(true);
  });

  it("diagValidatedValue returns undefined — never false — for everything else", () => {
    // Returning `false` is the bug: TanStack Router writes `diag=false`
    // into the URL when it syncs the validated search, and from then on
    // the flag reads as explicitly off (the 2026-12-06 live test opened
    // with ?diag=1 and the workspace URL came back
    // `?fresh=true&diag=false`).
    expect(diagValidatedValue(false)).toBeUndefined();
    expect(diagValidatedValue("false")).toBeUndefined();
    expect(diagValidatedValue("0")).toBeUndefined();
    expect(diagValidatedValue("")).toBeUndefined();
    expect(diagValidatedValue(undefined)).toBeUndefined();
    expect(diagValidatedValue(null)).toBeUndefined();
    expect(diagValidatedValue(1)).toBeUndefined();
  });

  it("hasDiagFlag reads diag=false as off, not on", () => {
    expect(hasDiagFlag("?fresh=true&diag=false")).toBe(false);
    expect(hasDiagFlag("?diag=1")).toBe(true);
    expect(hasDiagFlag("?diag=true")).toBe(true);
  });
});
