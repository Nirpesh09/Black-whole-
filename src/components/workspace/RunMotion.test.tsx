import { fireEvent, render as mount } from "@testing-library/react";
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

// File names have inline code styling. Assert the text read by users.
function visibleText(markup: string) {
  return new DOMParser().parseFromString(markup, "text/html").body.textContent ?? "";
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
    expect(visibleText(updated)).toContain("Writing two.ts");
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
      { type: "data-tasks", data: { tasks: [{ title: "Publish", status: "skipped" }] } },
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

describe("Studio execution details", () => {
  it("names the actual files edited and never renders a completion bar", () => {
    const html = render([
      {
        type: "tool-apply_patch",
        toolCallId: "edit",
        input: { edits: [{ path: "src/menu.tsx", find: "private input" }] },
        state: "output-available",
        output: { applied: true, diffs: [{ path: "src/menu.tsx" }] },
      },
    ]);
    expect(visibleText(html)).toContain("Changed src/menu.tsx");
    expect(html).not.toContain("private input");
    expect(html).not.toMatch(/progressbar|<progress|nr-track/);
  });
  it("keeps the current background action in one place", () => {
    const html = render([
      {
        type: "data-timeline",
        entries: ["→ Reading menu.tsx…", "✓ Read menu.tsx", "→ Editing menu.tsx…"],
      },
    ]);
    expect(visibleText(html).match(/Editing menu.tsx/g)).toHaveLength(1);
    expect(visibleText(html)).toContain("Read menu.tsx");
    expect(visibleText(html)).not.toContain("Reading menu.tsx");
  });
  it("does not count a rejected patch or animate a historical failure", () => {
    const html = render(
      [
        {
          type: "tool-apply_patch",
          toolCallId: "edit",
          input: { edits: [{ path: "menu.tsx" }] },
          state: "output-available",
          output: { applied: false, errors: ["missing"] },
        },
      ],
      false,
    );
    expect(html).toContain("apply patch failed");
    expect(html).not.toMatch(/file written|ink-pulse|data-settle="true"/);
  });
});

it("breathes once for a new server result and never replays the recovered log", () => {
  const timeline = (entries: string[], live = true) => {
    const parts = [{ type: "data-timeline", entries }];
    return <NormalRunTimeline parts={parts} activity={collectActivity(parts, live)} live={live} />;
  };
  // jsdom has no layout. Give rendered marks a client rect as in a visible tab.
  const rect = new DOMRect(0, 0, 15, 15);
  const bounds = vi
    .spyOn(SVGElement.prototype, "getClientRects")
    .mockReturnValue(Object.assign([rect], { item: (i: number) => (i === 0 ? rect : null) }));
  try {
    const entries = ["✓ Read header.tsx", "→ Editing header.tsx…"];
    const { container, rerender, unmount } = mount(timeline(entries));
    const settling = () => container.querySelectorAll('[data-settle="true"]');
    expect(container.querySelectorAll(".ink-pulse")).toHaveLength(1);
    expect(settling()).toHaveLength(0);
    const updated = [...entries, "✓ Changed header.tsx", "→ Running checks…"];
    rerender(timeline(updated));
    expect(settling()).toHaveLength(1);
    fireEvent.animationEnd(settling()[0]);
    rerender(timeline(updated));
    expect(settling()).toHaveLength(0);
    rerender(timeline(updated, false));
    expect(container.querySelector(".ink-pulse")).toBeNull();
    unmount();
  } finally {
    bounds.mockRestore();
  }
});

describe("Normal Agent event transitions", () => {
  it("keeps a neutral status on heartbeats and groups completed operations", () => {
    const entries = ["✓ Read app.ts", "✓ Read nav.ts", "✓ Codebase searched", "✓ run command done"];
    const view = (updatedAt: number) => {
      const parts = [
        { type: "data-timeline", entries },
        { type: "data-heartbeat", data: { updatedAt } },
      ];
      return <NormalRunTimeline parts={parts} live activity={collectActivity(parts, true)} />;
    };
    const { container, rerender, unmount } = mount(view(Date.now() - 1000));
    const label = container.querySelector(".ink-waiting");
    expect(label?.textContent).toBe("Waiting for an update");
    const button = container.querySelector(".ink-group button")!;
    expect(button.textContent).toBe("Read 2 files, searched 1 time, ran 1 command");
    fireEvent.click(button);
    rerender(view(Date.now()));
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelector(".ink-waiting")).toBe(label);
    expect(container.querySelectorAll(".ink-step")).toHaveLength(4);
    unmount();
  });

  it("keeps public paragraphs between operation groups after the timeline rolls", () => {
    const parts = [
      {
        type: "data-timeline",
        offset: 90,
        entries: ["✓ Read page.ts", "⚠ command failed", "→ Editing nav.ts…"],
        updates: [{ after: 91, text: "I found the link." }],
      },
      { type: "text", text: "synthetic log" },
      { type: "reasoning", text: "private trace" },
    ];
    const output = visibleText(render(parts));
    expect(output).toMatch(/Read 1 file.*I found the link.*1 failed.*Editing nav.ts/);
    expect(output).not.toMatch(/synthetic log|private trace/);
  });

  it("preserves already displayed words while the public answer grows", () => {
    const view = (text: string) => {
      const parts = [{ type: "data-public-opening", data: { text } }];
      return <NormalRunTimeline parts={parts} live activity={collectActivity(parts, true)} />;
    };
    const { container, rerender, unmount } = mount(view("Checking the "));
    const first = container.querySelector(".ink-public span");
    rerender(view("Checking the preview."));
    expect(container.querySelector(".ink-public span")).toBe(first);
    expect(container.querySelector(".ink-public")?.textContent).toBe("Checking the preview.");
    expect(container.querySelectorAll(".ink-word")).toHaveLength(1);
    unmount();
  });
});

describe("Evidence for a live status", () => {
  it.each([
    [],
    [{ type: "data-heartbeat", data: { updatedAt: Date.now() } }],
    [{ type: "reasoning", state: "done", text: "old plan" }],
    [{ type: "reasoning", state: "streaming", id: "thinking", text: "replayed plan" }],
    [{ type: "data-timeline", entries: ["▶ Agent started — working in background"] }],
  ])("does not infer thinking from silence or history %#", (...parts) => {
    const html = render(parts);
    expect(html).not.toContain("Thinking");
    expect(html).not.toContain("ink-sweep");
  });
  it("clears the previous operation on an explicit idle snapshot", () => {
    const parts = [
      { type: "data-timeline", entries: ["→ Reading old.ts…"] },
      { type: "data-live-action", data: { label: null } },
    ];
    expect(visibleText(render(parts))).toContain("Waiting for an update");
    expect(render(parts)).not.toContain("ink-sweep");
  });
  it("only animates confirmed work and stops after a stale heartbeat", () => {
    const view = (label: string | null, stamp = Date.now()) => {
      const parts = [
        { type: "data-live-action", data: { label } },
        { type: "data-heartbeat", data: { updatedAt: stamp } },
      ];
      return <NormalRunTimeline parts={parts} live activity={collectActivity(parts, true)} />;
    };
    const { container, rerender, unmount } = mount(view("Thinking"));
    const current = () => container.querySelector(".ink-sweep");
    expect(current()?.textContent).toBe("Thinking");
    rerender(view("Writing response"));
    expect(current()?.textContent).toBe("Writing response");
    rerender(view("Running checks"));
    expect(current()?.textContent).toBe("Running checks");
    rerender(view("Thinking", Date.now() - 31000));
    expect(current()).toBeNull();
    expect(container.textContent).toContain("Waiting for the server");
    rerender(view(null));
    expect(current()).toBeNull();
    unmount();
  });
  it("does not mark a negative tool result as successful", () => {
    const html = render([
      {
        type: "tool-run_command",
        toolCallId: "negative",
        state: "output-available",
        output: { success: false },
      },
    ]);
    expect(visibleText(html)).toContain("1 failed");
  });
});
