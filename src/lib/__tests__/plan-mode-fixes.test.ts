import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  modeStatement,
  normalizeReasoningLevel,
  type ReasoningLevel,
} from "@/lib/reasoning-effort";
import { nextNoProgressRounds } from "@/lib/run-health";
import {
  latestPendingPlan,
  latestPendingPlanEntry,
  loadPlanDecisions,
  planDecisionKey,
  readPlanDecision,
  writePlanDecision,
  type AgentPlan,
} from "@/components/agent/PlanCard";

// 2026-12-06 Plan-mode failure (phone screenshot): the agent proposed the
// plan exactly as instructed — research, review, propose_plan, "Plan ready"
// with Approve & build / Edit plan buttons — and the run then FAILED with
// "The agent replied without running anything" + the red banner "no
// actions: the agent produced no commands and no file changes across two
// rounds". Three proven causes, all in this file's scope:
//   (1) The drain had no "plan proposed, awaiting approval" state: the
//   plan run classifies as route "build" (classifyRoute at run creation
//   never receives the mode), so the file-less plan round counted as an
//   EMPTY build, the drain nudged it to "build now with build_website"
//   (a tool plan mode cannot call), and the second prose-only round hit
//   (2/2) and failed. The fix: build-chat reports planProposed in the
//   data-summary, the drain treats a proposed plan as the round's
//   progress (nextNoProgressRounds planProposed flag) and never as an
//   empty build — so the run finishes awaiting approval instead of
//   failing. The drain wiring itself is route-module code (not
//   importable in this harness): parse-check + live test cover it.
//   (2) The approval UI lived only inline under the plan message, with
//   Approve/Edit only — no Deny, no Review, nothing above the prompt
//   bar. The fix is the PlanApprovalBar pop-up above the prompt bar,
//   sharing one decision record with the inline card.
//   (3) The model was never told its mode: on Low/Medium the capability
//   block is empty, so the system prompt carried no level at all. The
//   fix is modeStatement, appended on every level and every run.

describe("modeStatement — the agent sees its mode, on every level", () => {
  const levels: ReasoningLevel[] = ["standard", "deep", "expert", "max"];
  const labels: Record<ReasoningLevel, string> = {
    standard: "Low",
    deep: "Medium",
    expert: "High",
    max: "Max",
  };

  for (const level of levels) {
    it(`names the ${labels[level]} level`, () => {
      expect(modeStatement(level)).toContain(labels[level]);
    });
  }

  it("Low says what it does NOT do (no deep research, no repair loop)", () => {
    const text = modeStatement("standard");
    expect(text).toMatch(/do NOT do deep web research/i);
    expect(text).toMatch(/repair loop/i);
  });

  it("Medium is the normal build level, no forced research", () => {
    expect(modeStatement("deep")).toMatch(/no forced web research/i);
  });

  it("High mandates research first and a test loop", () => {
    const text = modeStatement("expert");
    expect(text).toMatch(/research first/i);
    expect(text).toMatch(/test in a loop/i);
  });

  it("Max holds nothing back", () => {
    const text = modeStatement("max");
    expect(text).toMatch(/nothing held back/i);
    expect(text).toMatch(/deepest research/i);
  });

  it("each level's statement is distinct — no shared canned text", () => {
    const texts = levels.map((l) => modeStatement(l));
    expect(new Set(texts).size).toBe(levels.length);
  });

  it("unset / unknown levels default to Low (the startup default)", () => {
    expect(normalizeReasoningLevel(undefined)).toBe("standard");
    expect(normalizeReasoningLevel("bogus")).toBe("standard");
    expect(normalizeReasoningLevel(null)).toBe("standard");
    expect(modeStatement(normalizeReasoningLevel(undefined))).toContain("LOW");
    expect(modeStatement(normalizeReasoningLevel(undefined))).toMatch(/default/i);
  });
});

describe("nextNoProgressRounds — a proposed plan is progress, not silence", () => {
  const silent = {
    actions: 0,
    files: 0,
    commands: 0,
    transientFailure: false,
    hadToolCalls: true,
  };

  it("a plan-proposing round resets the counter even with zero files/commands", () => {
    expect(nextNoProgressRounds({ ...silent, current: 1, planProposed: true })).toBe(0);
  });

  it("the same silent round WITHOUT a plan increments (the old behaviour)", () => {
    expect(nextNoProgressRounds({ ...silent, current: 1 })).toBe(2);
  });

  it("a plan proposal beats a transient failure too — the round delivered", () => {
    expect(
      nextNoProgressRounds({
        ...silent,
        transientFailure: true,
        current: 1,
        planProposed: true,
      }),
    ).toBe(0);
  });

  it("a transient round that never acted and proposed no plan still pauses", () => {
    expect(
      nextNoProgressRounds({
        actions: 0,
        files: 0,
        commands: 0,
        transientFailure: true,
        hadToolCalls: false,
        current: 1,
      }),
    ).toBe(1);
  });
});

function planMessage(key: string, plan: AgentPlan, state = "output-available") {
  return {
    parts: [
      {
        type: "tool-propose_plan",
        state,
        toolCallId: key,
        output: { plan },
      },
    ],
  };
}

describe("latestPendingPlanEntry — the pop-up and the inline card read the same plan", () => {
  const pendingPlan: AgentPlan = {
    title: "Tutor marketplace",
    pages: ["index.html"],
    files: ["index.html"],
    steps: ["Build the shell"],
    awaiting_approval: true,
  };
  const approvedPlan: AgentPlan = {
    ...pendingPlan,
    title: "Tutor marketplace v2",
    awaiting_approval: false,
  };

  it("returns the newest awaiting plan WITH its key", () => {
    const entry = latestPendingPlanEntry([
      planMessage("call-1", approvedPlan),
      planMessage("call-2", pendingPlan),
    ]);
    expect(entry?.key).toBe("call-2");
    expect(entry?.plan.title).toBe("Tutor marketplace");
    expect(
      latestPendingPlan([planMessage("call-1", approvedPlan), planMessage("call-2", pendingPlan)])
        ?.title,
    ).toBe("Tutor marketplace");
  });

  it("returns null when the newest plan is no longer awaiting approval", () => {
    expect(
      latestPendingPlanEntry([
        planMessage("call-1", pendingPlan),
        planMessage("call-2", approvedPlan),
      ]),
    ).toBeNull();
    expect(
      latestPendingPlan([
        planMessage("call-1", pendingPlan),
        planMessage("call-2", approvedPlan),
      ]),
    ).toBeNull();
  });

  it("ignores plans whose tool call never completed", () => {
    expect(
      latestPendingPlanEntry([planMessage("call-1", pendingPlan, "input-available")]),
    ).toBeNull();
  });

  it("ignores non-plan parts and empty history", () => {
    expect(latestPendingPlanEntry([{ parts: [{ type: "text", text: "hi" }] }])).toBeNull();
    expect(latestPendingPlanEntry([])).toBeNull();
  });
});

// --- Plan decision storage: a tiny in-memory localStorage stand-in. ---
class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(k: string): string | null {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, String(v));
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
  clear(): void {
    this.map.clear();
  }
}

describe("plan decisions — Approve/Deny recorded once, read everywhere", () => {
  const projectId = "proj-1";
  const otherProject = "proj-2";
  let storage: MemoryStorage;
  let prev: unknown;

  beforeEach(() => {
    storage = new MemoryStorage();
    prev = (globalThis as Record<string, unknown>).localStorage;
    (globalThis as Record<string, unknown>).localStorage = storage;
  });

  afterEach(() => {
    (globalThis as Record<string, unknown>).localStorage = prev;
  });

  it("write then read returns the decision; unknown keys return null", () => {
    expect(readPlanDecision(projectId, "call-9")).toBeNull();
    writePlanDecision(projectId, "call-9", "denied");
    expect(readPlanDecision(projectId, "call-9")).toBe("denied");
    writePlanDecision(projectId, "call-9", "approved");
    expect(readPlanDecision(projectId, "call-9")).toBe("approved");
  });

  it("decisions are scoped per project", () => {
    writePlanDecision(projectId, "call-1", "approved");
    expect(readPlanDecision(otherProject, "call-1")).toBeNull();
    expect(loadPlanDecisions(otherProject)).toEqual({});
    expect(loadPlanDecisions(projectId)).toEqual({ "call-1": "approved" });
  });

  it("a garbage stored value reads as no decision", () => {
    storage.setItem(planDecisionKey(projectId, "call-2"), "maybe");
    expect(readPlanDecision(projectId, "call-2")).toBeNull();
    expect(loadPlanDecisions(projectId)).toEqual({});
  });

  it("loadPlanDecisions returns every decision for the project", () => {
    writePlanDecision(projectId, "call-1", "approved");
    writePlanDecision(projectId, "call-2", "denied");
    writePlanDecision(otherProject, "call-3", "denied");
    expect(loadPlanDecisions(projectId)).toEqual({
      "call-1": "approved",
      "call-2": "denied",
    });
  });
});
