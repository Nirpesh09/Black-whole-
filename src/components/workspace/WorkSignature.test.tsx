import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { collectActivity, type AnyPart } from "@/components/agent/activity";
import { WorkSignature } from "./WorkSignature";
import { NormalRunTimeline } from "./NormalRunTimeline";
vi.mock("./BuildRun", () => ({ BuildRunIntro: () => null }));
const render = (parts: AnyPart[], live = true, detailed = false) =>
  renderToStaticMarkup(
    <NormalRunTimeline
      parts={parts}
      activity={collectActivity(parts, live)}
      live={live}
      detailed={detailed}
    />,
  );
const action = (label: string | null) => ({ type: "data-live-action", data: { label } });
it("derives the visual from each actual operation in both views", () => {
  for (const detailed of [false, true]) {
    expect(render([action("Running checks")], true, detailed)).toContain('data-motion="verify"');
    expect(render([action("Reading saved context")], true, detailed)).toContain(
      'data-motion="memory"',
    );
    expect(render([action("Writing 3 files")], true, detailed)).toContain('data-motion="files"');
    expect(render([{ type: "text", text: "Hello", state: "streaming" }], true, detailed)).toContain(
      'data-motion="write"',
    );
  }
});
it("stops for idle, stale and finished runs", () => {
  expect(render([action(null)])).not.toContain("data-motion");
  expect(
    render([
      action("Running checks"),
      { type: "data-heartbeat", data: { updatedAt: Date.now() - 40000 } },
    ]),
  ).not.toContain("data-motion");
  expect(render([action("Writing one file")], false)).not.toContain("data-motion");
});
it("varies motion by event without rendering its identifier or implying success", () => {
  const mark = (eventId: string, n = 1) =>
    renderToStaticMarkup(<WorkSignature kind="files" eventId={eventId} concurrency={n} />);
  const first = mark("private-file-name");
  expect(first).toBe(mark("private-file-name"));
  expect(first).not.toMatch(/private-file-name|progressbar|passed/);
  expect(first).not.toBe(mark("different"));
  expect(first).not.toBe(mark("private-file-name", 3));
  expect(first).toContain('aria-hidden="true"');
});
