import { describe, expect, it } from "vitest";
import { collectActivity, type AnyPart } from "@/components/agent/activity";
import { rowsFromParts } from "./NormalRunTimeline";

describe("normal background activity", () => {
  const rows = (parts: AnyPart[], live = true) =>
    rowsFromParts(parts, live, collectActivity(parts, live));
  it("shows background steps before saved tool results arrive", () => {
    const result = rows([
      { type: "reasoning", text: "Reviewing the project" },
      { type: "data-timeline", entries: ["✓ Project files read", "→ Running command: bun test"] },
    ]);
    expect(result.find((r) => r.id === "timeline-0")?.status).toBe("done");
    expect(result.find((r) => r.id === "timeline-1")?.status).toBe("running");
    expect(result.filter((r) => r.kind === "tool")).toHaveLength(0);
  });
  it("preserves actual task states including blockers", () => {
    const result = rows([
      {
        type: "data-tasks",
        data: {
          tasks: [
            { title: "Write files", status: "done" },
            { title: "Run checks", status: "running" },
            { title: "Connect API", status: "failed", note: "API key needed" },
            { title: "Publish", status: "pending" },
          ],
        },
      },
    ]);
    expect(result.map((r) => r.status)).toEqual(["done", "running", "error", "recorded"]);
    expect(result.find((r) => r.id === "task-2")?.detail).toContain("API key needed");
  });
  it("does not invent success for earlier start events or stopped runs", () => {
    expect(
      rows([{ type: "data-timeline", entries: ["→ Reading file", "→ Checking code"] }], false).map(
        (r) => r.status,
      ),
    ).toEqual(["recorded", "recorded"]);
  });
  it("prefers detailed tool results without duplicating background lines", () => {
    const result = rows([
      { type: "data-timeline", entries: ["✓ Files written"] },
      {
        type: "tool-run_command",
        toolCallId: "command-1",
        state: "output-available",
        input: { command: "bun test" },
        output: { exitCode: 1 },
      },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]?.status).toBe("error");
    expect(result[0]?.exitCode).toBe(1);
  });
  it("shows the research block as its own row with real source URLs", () => {
    const result = rows([
      { type: "reasoning", text: "Planning the build" },
      {
        type: "data-research",
        data: {
          sourcesFound: true,
          queries: ["Ather 450X price India 2026"],
          findings: [
            {
              query: "Ather 450X price India 2026",
              provider: "tavily",
              results: [
                { title: "Ather 450X Price", url: "https://www.atherenergy.com/450x" },
                { title: "Ather review", url: "https://example.com/ather-review" },
              ],
            },
          ],
        },
      },
    ]);
    const research = result.find((r) => r.kind === "research");
    expect(research?.label).toBe("Research — 2 sources");
    expect(research?.detail).toContain("https://www.atherenergy.com/450x");
    expect(research?.detail).toContain("https://example.com/ather-review");
    // Public research is visible, without a row for private reasoning.
    expect(result.map((row) => row.kind)).toEqual(["research"]);
    expect(JSON.stringify(result)).not.toContain("Planning the build");
  });
  it("shows the honest no-sources note when research found nothing", () => {
    const result = rows([
      {
        type: "data-research",
        data: {
          sourcesFound: false,
          note: "Live web research returned no usable sources for this request — building from the request alone, no invented sources.",
          findings: [],
        },
      },
    ]);
    const research = result.find((r) => r.kind === "research");
    expect(research?.label).toBe("Research — no live sources");
    expect(research?.detail).toContain("no usable sources");
    expect(research?.detail).not.toContain("http");
  });
});
