import { describe, expect, it } from "vitest";
import { armSkills, skillPromptBlock } from "../agent-skillbook";
describe("workspace engineering skill", () => {
  it("arms the workspace method even without English trigger words", () => {
    const ids = armSkills("मेरी वेबसाइट बेहतर बनाओ").map((skill) => skill.id);
    expect(ids[0]).toBe("workspace-engineering");
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeLessThanOrEqual(6);
  });
  it("reserves one slot and still selects task-specific skills", () => {
    const input = "fix an error that crashes";
    expect(armSkills(input, 0)).toEqual([]);
    expect(armSkills(input, 1).map((skill) => skill.id)).toEqual(["workspace-engineering"]);
    expect(armSkills(input, 2).map((skill) => skill.id)).toEqual([
      "workspace-engineering",
      "debugging",
    ]);
  });
  it("requires evidence within the existing authorization", () => {
    const block = skillPromptBlock(armSkills("anything", 1));
    expect(block).toContain("manifest scripts and lockfile");
    expect(block).toContain("existing authorization and sandbox limits");
    expect(block).toContain("explicitly reported as unverified");
  });
});
