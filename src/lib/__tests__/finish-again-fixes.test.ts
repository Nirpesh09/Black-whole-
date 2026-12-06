// Tests for the 2026-12-06 finish-again fixes (live test workspace
// ec1cc42b-dd26-4e1c-8ca4-a2d32e0ae1d1, Max, scooter prompt): the run ended
// on "Agent chat failed" after all 5 tasks were done and checks passed,
// the header counter read 0/5, the summary counted 6 files for 2 real
// ones, the serve step died on `python3 -m http.server` via run_command,
// and the [rust-harness] success lines showed at ERROR level in Lovable.
//
// The drain wiring itself (mid-repair conversion in agent-background.ts,
// the execOnMachine refusal, the BuildChat memo) is covered by the
// transpile parse-check + the live test — these tests pin the pure rules
// the wiring depends on.

import { describe, expect, it } from "vitest";
import { keepErrorHistoryParts } from "../agent-message-parts";
import { latestTasksFromMessages } from "../../components/agent/activity";
import { isServerStartCommand, SERVER_START_REFUSAL } from "../terminal-policy";
import { shouldRetryFatalMidRepair } from "../run-health";

describe("keepErrorHistoryParts keeps the failed round's task list and summary", () => {
  const doneTool = {
    type: "tool-write_file",
    state: "output-available",
    output: { written: true },
  };

  it("keeps data-tasks so the task card reads the final state after a failed run", () => {
    const parts = [
      { type: "text", text: "Agent chat failed, try again later." },
      {
        type: "data-tasks",
        data: {
          tasks: [
            { title: "Write index.html", status: "done" },
            { title: "Serve and confirm", status: "done" },
          ],
        },
      },
      doneTool,
    ];
    const kept = keepErrorHistoryParts(parts);
    expect(kept).toContainEqual(parts[1]);
    expect(kept).toContainEqual(doneTool);
    // Prose is still dropped (the established rule): the task list rides
    // on the data part, not the text.
    expect(kept.some((p) => p.type === "text")).toBe(false);
  });

  it("keeps data-summary so the headline counts distinct files, not write operations", () => {
    const parts = [
      { type: "text", text: "Agent chat failed, try again later." },
      {
        type: "data-summary",
        data: { filesChanged: ["index.html", "og-card.svg"], checksOk: true },
      },
    ];
    const kept = keepErrorHistoryParts(parts);
    expect(kept).toHaveLength(1);
    expect(kept[0].data.filesChanged).toEqual(["index.html", "og-card.svg"]);
  });

  it("still drops other data-* parts and dangling tool calls", () => {
    const parts = [
      { type: "text", text: "Agent chat failed, try again later." },
      { type: "data-timeline", entries: ["step"] },
      { type: "data-heartbeat", data: { updatedAt: 1 } },
      { type: "tool-read_file", state: "input-available" },
      { type: "tool-write_file", state: "output-error", output: { error: "x" } },
    ];
    const kept = keepErrorHistoryParts(parts);
    // The text part is dropped by the established rule; only the
    // completed tool call survives.
    expect(kept.map((p) => p.type)).toEqual(["tool-write_file"]);
  });
});

describe("latestTasksFromMessages scans all assistant messages", () => {
  const pending = (title: string) => ({ title, status: "pending" });
  const done = (title: string) => ({ title, status: "done" });

  it("returns the newest data-tasks even when the last message has none", () => {
    const messages = [
      {
        role: "assistant",
        parts: [
          {
            type: "data-tasks",
            data: { tasks: [done("Write index.html"), done("Serve and confirm")] },
          },
        ],
      },
      { role: "assistant", parts: [{ type: "text", text: "Agent chat failed, try again later." }] },
    ];
    expect(latestTasksFromMessages(messages)).toEqual([
      done("Write index.html"),
      done("Serve and confirm"),
    ]);
  });

  it("prefers the live synthetic message's list over an older persisted one", () => {
    const messages = [
      {
        role: "assistant",
        parts: [
          {
            type: "data-tasks",
            data: { tasks: [pending("Write index.html"), pending("Serve and confirm")] },
          },
        ],
      },
      {
        role: "assistant",
        parts: [
          {
            type: "data-tasks",
            data: { tasks: [done("Write index.html"), pending("Serve and confirm")] },
          },
        ],
      },
    ];
    expect(latestTasksFromMessages(messages)).toEqual([
      done("Write index.html"),
      pending("Serve and confirm"),
    ]);
  });

  it("skips user messages and returns [] when no task list exists anywhere", () => {
    expect(
      latestTasksFromMessages([
        { role: "user", parts: [{ type: "data-tasks", data: { tasks: [done("x")] } }] },
        { role: "assistant", parts: [{ type: "text", text: "hello" }] },
      ]),
    ).toEqual([]);
    expect(latestTasksFromMessages([])).toEqual([]);
    expect(latestTasksFromMessages([null, undefined] as never)).toEqual([]);
  });

  it("skips an empty data-tasks list and keeps scanning older messages", () => {
    const messages = [
      {
        role: "assistant",
        parts: [{ type: "data-tasks", data: { tasks: [done("Write index.html")] } }],
      },
      { role: "assistant", parts: [{ type: "data-tasks", data: { tasks: [] } }] },
    ];
    expect(latestTasksFromMessages(messages)).toEqual([done("Write index.html")]);
  });
});

describe("isServerStartCommand refuses server starts, allows builds and tests", () => {
  it("refuses the exact live failure and its common shapes", () => {
    expect(isServerStartCommand("python3 -m http.server 8073")).toBe(true);
    expect(isServerStartCommand("cd /home/user/project && python3 -m http.server 8073")).toBe(
      true,
    );
    expect(isServerStartCommand("PORT=8073 python -m http.server")).toBe(true);
    expect(isServerStartCommand("npm run dev")).toBe(true);
    expect(isServerStartCommand("npm start")).toBe(true);
    expect(isServerStartCommand("yarn dev")).toBe(true);
    expect(isServerStartCommand("pnpm run preview")).toBe(true);
    expect(isServerStartCommand("npx serve dist")).toBe(true);
    expect(isServerStartCommand("npx vite")).toBe(true);
    expect(isServerStartCommand("npx vite preview")).toBe(true);
    expect(isServerStartCommand("vite")).toBe(true);
    expect(isServerStartCommand("next dev")).toBe(true);
    expect(isServerStartCommand("next start")).toBe(true);
    expect(isServerStartCommand("npm run build && npm run dev")).toBe(true);
  });

  it("allows builds, tests, installs and one-shot scripts", () => {
    expect(isServerStartCommand("npm run build")).toBe(false);
    expect(isServerStartCommand("npm test")).toBe(false);
    expect(isServerStartCommand("npx vite build")).toBe(false);
    expect(isServerStartCommand("next build")).toBe(false);
    expect(isServerStartCommand("python3 -m pip install requests")).toBe(false);
    expect(isServerStartCommand("node server.js")).toBe(false);
    expect(isServerStartCommand("ls -la")).toBe(false);
    expect(isServerStartCommand("")).toBe(false);
  });

  it("the refusal names run_dev_server", () => {
    expect(SERVER_START_REFUSAL).toContain("run_dev_server");
    expect(SERVER_START_REFUSAL).toContain("120s");
  });
});

describe("shouldRetryFatalMidRepair gates the fatal-to-retry conversion", () => {
  it("retries when files exist and the last check really failed", () => {
    expect(shouldRetryFatalMidRepair({ hasFiles: true, checksOk: false })).toBe(true);
  });

  it("does not retry when nothing was written", () => {
    expect(shouldRetryFatalMidRepair({ hasFiles: false, checksOk: false })).toBe(false);
  });

  it("does not retry when the last check passed (the finish rules own that case)", () => {
    expect(shouldRetryFatalMidRepair({ hasFiles: true, checksOk: true })).toBe(false);
  });

  it("retries on a null verdict — a run that wrote files but never verified retries, it does not finish", () => {
    // 2026-12-06 Max live test: the run wrote index.html, styles.css and
    // script.js, then died on a provider error before any check ran —
    // checksOk null, not false — and the old `=== false` gate let it
    // settle failed with the build sitting on disk. A null verdict now
    // retries (same as a real failure). This is still safe: the retry
    // only buys another round, and the finish rules still require a real
    // passing check (checksOk === true) to complete, so a run that never
    // verifies can be retried but can never finish.
    expect(shouldRetryFatalMidRepair({ hasFiles: true, checksOk: null })).toBe(true);
    expect(shouldRetryFatalMidRepair({ hasFiles: true, checksOk: undefined })).toBe(true);
    // And a run that wrote nothing still never retries, null or not
    // (Spider-Verse protection).
    expect(shouldRetryFatalMidRepair({ hasFiles: false, checksOk: null })).toBe(false);
    expect(shouldRetryFatalMidRepair({ hasFiles: false, checksOk: undefined })).toBe(false);
  });
});
