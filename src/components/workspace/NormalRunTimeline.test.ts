import { describe, expect, it, vi } from "vitest";
import { collectActivity } from "@/components/agent/activity";
import { rowsFromParts } from "./NormalRunTimeline";

vi.mock("./BuildRun", () => ({ BuildRunIntro: () => null }));

describe("Normal Agent’s public activity", () => {
  it("never renders raw reasoning as progress", () => {
    const parts = [{ type: "reasoning", text: "private provider reasoning", state: "streaming" }];
    expect(rowsFromParts(parts, true, collectActivity(parts, true))).toEqual([]);
  });

  it("keeps a tool row’s identity as terminal results arrive", () => {
    const tool = { type: "tool-run_command", toolCallId: "cmd1", input: { command: "npm test" } };
    const running = { ...tool, state: "input-available" };
    const failed = { ...tool, state: "output-available", output: { exitCode: 1 } };
    expect(rowsFromParts([running], true, collectActivity([], true))).toMatchObject([
      { id: "tool-cmd1", status: "running", preview: "npm test" },
    ]);
    expect(rowsFromParts([running, failed], true, collectActivity([], true))).toMatchObject([
      { id: "tool-cmd1", status: "error", exitCode: 1 },
    ]);
  });

  it.each([
    ["Queued", "recorded"],
    ["✓ Files written", "done"],
    ["↻ Retrying", "running"],
    ["✕ Command failed", "error"],
  ])("preserves the meaning of a background event: %s", (entry, status) => {
    const parts = [{ type: "data-timeline", entries: [entry] }];
    expect(rowsFromParts(parts, true, collectActivity(parts, true))).toMatchObject([{ status }]);
  });

  it("does not leave denied operations running", () => {
    const parts = [{ type: "tool-run_command", toolCallId: "denied", state: "output-denied" }];
    expect(rowsFromParts(parts, true, collectActivity(parts, true))).toMatchObject([
      { status: "error", label: "run command denied" },
    ]);
  });
});
