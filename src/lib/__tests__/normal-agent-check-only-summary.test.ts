import { describe, expect, it } from "vitest";
import { runHeadline } from "../agent-answer";

function settledChecks(checksOk: boolean | null) {
  return [{ type: "data-summary", data: { filesChanged: [], checksOk } }];
}

describe("Normal Agent check-only run summaries", () => {
  it("shows a warning if verification failed without any file changes", () => {
    expect(runHeadline(settledChecks(false))).toEqual({
      tone: "warn",
      text: "Finished with open issues",
    });
  });

  it("does not claim a build when no files changed and checks passed or did not run", () => {
    expect(runHeadline(settledChecks(true))).toBeNull();
    expect(runHeadline(settledChecks(null))).toBeNull();
  });
});
