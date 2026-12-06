import { describe, expect, it } from "vitest";
import {
  activityStepTotals,
  collectActivity,
  hasUnresolvedErrors,
  unresolvedErrorSteps,
  verificationFamily,
  type Activity,
  type ActivityStep,
  type AnyPart,
} from "@/components/agent/activity";

// 2026-12-06 Max live test (workspace e06d3b00): the run finished cleanly
// — all tasks closed, final checks 0 errors, preview verified — yet
// Mission Control said "Finished with issues" at 35/36 steps. The cause:
// verify_preview emits one data-step per call with a timestamped id
// (`verify-audit-<ts>`), and run_checks does the same (`checks-<ts>`).
// The first audit found one issue (form #1: no action, no submit
// handler) so its step is status "error"; the agent fixed it and
// re-verified clean, which emits a NEW step with status "done".
// collectActivity keeps both (it merges only on identical ids), so the
// stale "error" step poisoned the verdict forever — and the step count
// could never reach N/N either, because only status "done" counted.

function step(key: string, status: ActivityStep["status"], kind: ActivityStep["kind"] = "step"): ActivityStep {
  return { key, label: key, status, kind };
}

function dataStepPart(id: string, status: ActivityStep["status"]): AnyPart {
  return { type: "data-step", data: { id, label: id, status, phase: "verify" } };
}

function toolPart(toolCallId: string, state: string): AnyPart {
  return { type: `tool-write_file`, toolCallId, state, input: { path: "index.html" } };
}

function activity(steps: ActivityStep[], timelineEntries: string[] = []): Activity {
  return { steps, timelineEntries } as Activity;
}

// ─── Q1: the verification family ──────────────────────────────────────────

describe("finished-with-issues Q1: verificationFamily", () => {
  it("groups timestamped verification steps by check", () => {
    expect(verificationFamily(step("step:verify-audit-1765000000000", "error"))).toBe("verify-audit");
    expect(verificationFamily(step("step:verify-render-1765000000000", "done"))).toBe("verify-render");
    expect(verificationFamily(step("step:verify-live-1765000000000", "done"))).toBe("verify-live");
    expect(verificationFamily(step("step:checks-1765000000000", "error"))).toBe("checks");
  });

  it("returns null for tool steps", () => {
    expect(verificationFamily(step("tool:abc123:4", "error", "tool"))).toBeNull();
  });

  it("returns null for uuid-keyed steps (no re-run link)", () => {
    expect(verificationFamily(step("step:img-a1b2c3d4", "error"))).toBeNull();
    expect(verificationFamily(step("step:cmd-9f2e71ab", "error"))).toBeNull();
    // Even an all-digits uuid must not strip to a family: "cmd" is not a
    // verification family, so a failed command can never be resolved by
    // an unrelated later command.
    expect(verificationFamily(step("step:cmd-12345678", "error"))).toBeNull();
    expect(verificationFamily(step("step:restore-12345678", "error"))).toBeNull();
  });

  it("returns null for ids without a timestamp suffix", () => {
    expect(verificationFamily(step("step:checks", "error"))).toBeNull();
    expect(verificationFamily(step("step:undefined", "error"))).toBeNull();
  });
});

// ─── Q2: resolved vs unresolved errors ────────────────────────────────────

describe("finished-with-issues Q2: unresolvedErrorSteps", () => {
  it("resolves an audit error superseded by a later clean audit", () => {
    const steps = [
      step("step:verify-audit-1765000000000", "error"),
      step("step:verify-audit-1765000001000", "done"),
    ];
    expect(unresolvedErrorSteps(steps)).toEqual([]);
    expect(hasUnresolvedErrors(steps)).toBe(false);
  });

  it("resolves a checks error superseded by a later clean checks run", () => {
    const steps = [
      step("step:checks-1765000000000", "error"),
      step("step:checks-1765000001000", "done"),
    ];
    expect(unresolvedErrorSteps(steps)).toEqual([]);
  });

  it("keeps an error with no later re-run in its family", () => {
    const steps = [step("step:verify-audit-1765000000000", "error")];
    expect(unresolvedErrorSteps(steps)).toEqual(steps);
    expect(hasUnresolvedErrors(steps)).toBe(true);
  });

  it("keeps an error when the family only ever fails again", () => {
    const steps = [
      step("step:verify-audit-1765000000000", "error"),
      step("step:verify-audit-1765000001000", "error"),
    ];
    expect(unresolvedErrorSteps(steps)).toHaveLength(2);
  });

  it("keeps an error when the later re-run is still in flight", () => {
    const steps = [
      step("step:verify-audit-1765000000000", "error"),
      step("step:verify-audit-1765000001000", "running"),
    ];
    expect(unresolvedErrorSteps(steps)).toHaveLength(1);
  });

  it("does NOT resolve when the check passed first and failed later", () => {
    // Order matters: a family that passed once and then failed (and was
    // never re-passed) is still an open issue.
    const steps = [
      step("step:checks-1765000000000", "done"),
      step("step:checks-1765000001000", "error"),
    ];
    expect(unresolvedErrorSteps(steps)).toHaveLength(1);
    expect(hasUnresolvedErrors(steps)).toBe(true);
  });

  it("does NOT resolve one family with another family's success", () => {
    const steps = [
      step("step:verify-audit-1765000000000", "error"),
      step("step:verify-render-1765000001000", "done"),
    ];
    expect(unresolvedErrorSteps(steps)).toHaveLength(1);
  });

  it("resolves one family while another still errors", () => {
    const steps = [
      step("step:verify-audit-1765000000000", "error"),
      step("step:verify-audit-1765000001000", "done"),
      step("step:checks-1765000002000", "error"),
    ];
    expect(unresolvedErrorSteps(steps)).toEqual([steps[2]]);
    expect(hasUnresolvedErrors(steps)).toBe(true);
  });

  it("never resolves a failed tool call, even when the tool later succeeds", () => {
    const steps = [
      step("tool:dev-1:3", "error", "tool"),
      step("tool:dev-2:9", "done", "tool"),
    ];
    expect(unresolvedErrorSteps(steps)).toHaveLength(1);
    expect(hasUnresolvedErrors(steps)).toBe(true);
  });

  it("never resolves a failed image generation (uuid-keyed, no retry link)", () => {
    const steps = [
      step("step:img-a1b2c3d4", "error"),
      step("step:img-9f8e7d6c", "done"),
    ];
    expect(unresolvedErrorSteps(steps)).toHaveLength(1);
  });

  it("returns [] for no steps", () => {
    expect(unresolvedErrorSteps([])).toEqual([]);
    expect(hasUnresolvedErrors([])).toBe(false);
  });
});

// ─── Q1+Q3: the 11:13 live-test shape, end to end through collectActivity ──

describe("finished-with-issues: the clean Max run shape", () => {
  it("a fixed-and-reverified audit reads clean: 36/36, no unresolved error", () => {
    // 34 successful tool steps, then the first verify_preview audit
    // finding the form issue, then the re-verification passing clean.
    const parts: AnyPart[] = Array.from({ length: 34 }, (_, i) => toolPart(`w${i}`, "output-available"));
    parts.push(dataStepPart("verify-audit-1765000000000", "error"));
    parts.push(dataStepPart("verify-audit-1765000001000", "done"));
    const a = collectActivity(parts, false);

    expect(a.steps).toHaveLength(36);
    // The old verdict: any error step at all fired "Finished with issues".
    expect(a.steps.some((s) => s.status === "error")).toBe(true);
    // The fixed verdict: the stale error was superseded by the clean audit.
    expect(hasUnresolvedErrors(a.steps)).toBe(false);
    expect(activityStepTotals(a)).toEqual({ done: 36, total: 36 });
  });

  it("a final check that still fails keeps the run short with issues", () => {
    const parts: AnyPart[] = Array.from({ length: 34 }, (_, i) => toolPart(`w${i}`, "output-available"));
    parts.push(dataStepPart("verify-audit-1765000000000", "error"));
    parts.push(dataStepPart("verify-audit-1765000001000", "error"));
    const a = collectActivity(parts, false);

    expect(hasUnresolvedErrors(a.steps)).toBe(true);
    expect(activityStepTotals(a)).toEqual({ done: 34, total: 36 });
  });

  it("timeline entries still count alongside resolved steps", () => {
    const a = activity(
      [
        step("step:verify-audit-1765000000000", "error"),
        step("step:verify-audit-1765000001000", "done"),
      ],
      ["Researching…", "Writing index.html…"],
    );
    expect(activityStepTotals(a)).toEqual({ done: 4, total: 4 });
  });

  it("an unresolved error still keeps the count short", () => {
    const a = activity([step("step:verify-audit-1765000000000", "error")]);
    expect(activityStepTotals(a)).toEqual({ done: 0, total: 1 });
  });
});
