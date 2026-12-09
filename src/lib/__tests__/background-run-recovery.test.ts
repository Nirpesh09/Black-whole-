import { describe, expect, it } from "vitest";
import { hasSavedQueuedUserTurn } from "../background-run-recovery";

const queued = "2026-12-09T11:00:00.000Z";
const before = "2026-12-09T10:59:50.000Z";
const after = "2026-12-09T11:00:01.000Z";
const turn = (createdAt: string, texts: string[], role = "user") => ({
  createdAt,
  role,
  parts: texts.map((text) => ({ type: "text", text })),
});

describe("queued background build recovery", () => {
  it("does not substitute an earlier identical prompt", () => {
    expect(
      hasSavedQueuedUserTurn([turn(after, ["repeat"])], [turn(before, ["repeat"])], queued),
    ).toBe(false);
  });
  it("reattaches persisted history when the entire current turn was saved", () => {
    const prompt = turn(after, ["two", "parts"]);
    expect(hasSavedQueuedUserTurn([prompt], [prompt], queued)).toBe(true);
    expect(hasSavedQueuedUserTurn([prompt], [turn(after, ["two"])], queued)).toBe(false);
    expect(
      hasSavedQueuedUserTurn([prompt], [turn(after, ["two", "parts"], "assistant")], queued),
    ).toBe(false);
  });
  it("preserves the queued payload when the timestamp or text is ambiguous", () => {
    const prompt = turn(queued, ["repeat"]);
    expect(hasSavedQueuedUserTurn([prompt], [prompt], queued)).toBe(false);
    expect(hasSavedQueuedUserTurn([prompt], [turn(after, ["repeat"])], "invalid")).toBe(false);
    expect(
      hasSavedQueuedUserTurn(
        [prompt, { role: "user", parts: [{ type: "file" }] }],
        [turn(after, ["repeat"])],
        queued,
      ),
    ).toBe(false);
  });
});
