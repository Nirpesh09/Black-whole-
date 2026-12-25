import { describe, it, expect, vi } from "vitest";
import { linkedDestination, testFilterArgument } from "../automation-safety";
import { runAgentAI } from "../warp-agent.server";
import { createAgentRun } from "../agent-runs.server";

const { generateText, from } = vi.hoisted(() => ({ generateText: vi.fn(), from: vi.fn() }));
vi.mock("ai", () => ({ generateText }));
vi.mock("../ai-gateway.server", () => ({ getModelProvider: () => "test" }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from } }));

describe("Automation boundaries", () => {
  it("only passes a single literal test name or path", () => {
    expect(testFilterArgument("tests/my component.test.tsx")).toBe("'tests/my component.test.tsx'");
    expect(testFilterArgument("")).toBe("");
    for (const input of ["-c", "--version", "a|b", "x'y", "a\nb", "a;b"])
      expect(() => testFilterArgument(input)).toThrow();
  });
  it("resolves existing GitHub destinations only from stored project settings", () => {
    expect(linkedDestination(null, "new-repo")).toBeNull();
    expect(linkedDestination("Company/Project", "company/project")).toBe("Company/Project");
    expect(() => linkedDestination(null, "company/project")).toThrow();
    expect(() => linkedDestination("Company/App", "Company/Other")).toThrow();
  });
  it("requires project ownership before any background run write", async () => {
    const q = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
    };
    from.mockReturnValue(q);
    await expect(createAgentRun({ projectId: "P", userId: "U", prompt: "test" })).rejects.toThrow(
      "Project not found",
    );
    expect(from).toHaveBeenCalledWith("projects");
    expect(q.eq.mock.calls).toEqual([
      ["id", "P"],
      ["user_id", "U"],
    ]);
    expect(from).not.toHaveBeenCalledWith("agent_runs");
  });
  it("keeps saved customization and memory in the user message", async () => {
    generateText.mockResolvedValue({
      text: '{"output":"Report","summary":"Summary","memory":false}',
    });
    const r = await runAgentAI({
      agentName: "SAMPLE-A",
      automationName: "SAMPLE-B",
      automationType: "toString",
      instructions: "SAMPLE-C",
      memory: [{ kind: "task", content: "SAMPLE-D" }],
    });
    const [system, user] = generateText.mock.calls[0][0].messages;
    expect(system.content).not.toContain("SAMPLE");
    expect(system.content).not.toContain("native code");
    expect(user.role).toBe("user");
    for (const letter of "ABCD") expect(user.content).toContain("SAMPLE-" + letter);
    expect(r.memory).toBeNull();
  });
});
