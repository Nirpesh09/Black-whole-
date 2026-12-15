import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { collectActivity, type AnyPart } from "@/components/agent/activity";
import { NormalRunTimeline } from "./NormalRunTimeline";

vi.mock("./BuildRun", () => ({ BuildRunIntro: () => null }));

function render(parts: AnyPart[], live = true) {
  return renderToStaticMarkup(
    <NormalRunTimeline parts={parts} activity={collectActivity(parts, live)} live={live} />,
  );
}

describe("Normal Agent motion and recaps", () => {
  it("uses a public thinking label and keeps provider text private", () => {
    const html = render([{ type: "reasoning", state: "streaming", text: "private trace" }]);
    expect(html).toContain("Thinking");
    expect(html).not.toContain("private trace");
  });

  it("counts distinct concurrent paths, then switches to the remaining operation", () => {
    const write = (path: string) => ({
      type: "tool-write_file",
      toolCallId: path,
      input: { path },
      state: "input-available",
    });
    const a = write("one.ts");
    const b = write("two.ts");
    expect(render([a, a, b])).toContain("Writing 2 files");
    const updated = render([a, b, { ...a, state: "output-available", output: { ok: true } }]);
    expect(updated).toContain("Writing two.ts");
    expect(updated).toContain("1 file written");
    expect(updated).not.toContain("Writing 2 files");
  });

  it.each([
    ["Writing tests/agent.ts…", "write"],
    ["Writing 4 files…", "files"],
    ["Tracing the issue…", "trace"],
    ["Loading skills…", "skill"],
    ["Running checks…", "verify"],
  ])("maps background activity %s to its own signal", (label, signal) => {
    const html = render([{ type: "data-timeline", entries: ["✓ Brief reviewed", "→ " + label] }]);
    expect(html).toContain(`data-live="true" data-kind="${signal}"`);
    expect(html).toContain("Brief reviewed");
  });

  it("shows skill guidance and the plan without turning skipped tasks into successes", () => {
    const html = render([
      {
        type: "data-skill",
        data: { id: "a11y", name: "Accessibility", teaches: "Label controls" },
      },
      {
        type: "data-tasks",
        data: { tasks: [{ title: "Publish", status: "skipped" }] },
      },
    ]);
    expect(html).toContain("Label controls");
    expect(html).toContain("0/1 done");
    expect(html).toContain("Skipped");
  });

  it("counts completed activities separately from plan outcomes", () => {
    const html = render(
      [
        { type: "data-timeline", entries: ["✓ Brief reviewed"] },
        {
          type: "data-tasks",
          data: {
            tasks: [
              { title: "Review", status: "done" },
              { title: "Deploy", status: "failed" },
            ],
          },
        },
      ],
      false,
    );
    expect(html).toContain("1 event completed");
    expect(html).not.toContain("2 events completed");
    expect(html).toContain("1/2 done · 1 failed");
  });

  it("retains failed evidence when only the server summary survives", () => {
    const html = render(
      [
        {
          type: "data-summary",
          data: {
            commandsRun: 2,
            commandsFailed: 1,
            checksOk: false,
            preview: { ready: false },
            filesChanged: [{ path: "index.html", added: 8, removed: 1, status: "modified" }],
          },
        },
      ],
      false,
    );
    expect(html).toContain("Run summary");
    expect(html).toContain("Checks failed");
    expect(html).toContain("Preview unavailable");
    expect(html).toContain("index.html");
    expect(html).toContain("2 commands (1 failed)");
    expect(html).not.toContain("Checks passed");
  });
});

describe("Normal Agent transcript", () => {
  it("only sweeps the live label and folds the finished transcript", () => {
    const parts = [
      {
        type: "tool-read_file",
        input: { path: "src/App.tsx" },
        state: "output-available",
        output: { ok: true },
      },
    ];
    const live = render(parts);
    expect(live).toContain("Explored 1 file");
    expect(live).toContain('class="nr-sweep">Thinking');
    const saved = render(parts, false);
    expect(saved).not.toContain("nr-sweep");
    expect(saved).toContain('aria-expanded="false"');
  });

  it("keeps an early failure out of folded history", () => {
    const entries = Array.from({ length: 7 }, (_, i) => "✓ Step " + i);
    expect(render([{ type: "data-timeline", entries }])).toContain("3 earlier events");
    entries[0] = "✕ Check failed";
    const html = render([{ type: "data-timeline", entries }]);
    expect(html).not.toContain("earlier events");
    expect(html).toContain("1 error");
  });
});
