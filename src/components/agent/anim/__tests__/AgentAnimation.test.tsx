import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import {
  MorphSpinner,
  WorkingWord,
  WorkingSessionLine,
  WORKING_WORDS,
  overwriteFrame,
} from "../AgentAnimation";

describe("MorphSpinner", () => {
  beforeEach(() =>
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "setInterval",
        "clearTimeout",
        "clearInterval",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "performance",
        "Date",
      ],
    }),
  );
  afterEach(() => vi.useRealTimers());

  it("cycles through the four glyph phases while active", () => {
    const { container } = render(<MorphSpinner active />);
    const seen = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const path = container.querySelector("path");
      seen.add(path?.getAttribute("d") ?? "");
      act(() => void vi.advanceTimersByTime(125));
    }
    // More than one distinct path means the shape actually morphs.
    expect(seen.size).toBeGreaterThan(1);
  });

  it("holds a single shape under reduced motion", () => {
    window.matchMedia = ((q: string) => ({
      matches: true,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    const { container } = render(<MorphSpinner active />);
    const first = container.querySelector("path")?.getAttribute("d");
    act(() => void vi.advanceTimersByTime(1000));
    expect(container.querySelector("path")?.getAttribute("d")).toBe(first);
  });
});

describe("WorkingWord", () => {
  beforeEach(() =>
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "setInterval",
        "clearTimeout",
        "clearInterval",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "performance",
        "Date",
      ],
    }),
  );
  afterEach(() => vi.useRealTimers());

  it("starts on a real working word", () => {
    render(<WorkingWord active />);
    expect(screen.getByTestId("working-word").textContent).toContain(WORKING_WORDS[0]);
  });

  it("overwrites characters in place instead of deleting the word", () => {
    const mid = overwriteFrame("Philosophizing", "Elucidating", 0.25);
    expect(mid.head).toBe("Phil");
    expect(mid.tail).toBe("idating");
    expect(mid.head + mid.tail).toBe("Philidating");
    // Nothing is blanked at any point of the walk.
    for (let p = 0; p <= 1.0001; p += 0.05) {
      const f = overwriteFrame("Philosophizing", "Elucidating", p);
      expect((f.head + f.tail).length).toBeGreaterThan(0);
    }
    expect(overwriteFrame("Philosophizing", "Elucidating", 1)).toEqual({
      head: "Philosophizing",
      tail: "",
    });
  });
});

describe("WorkingSessionLine", () => {
  beforeEach(() =>
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "setInterval",
        "clearTimeout",
        "clearInterval",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "performance",
        "Date",
      ],
    }),
  );
  afterEach(() => vi.useRealTimers());

  it("counts up from the real start time", () => {
    const startedAt = Date.now() - 65_000;
    render(<WorkingSessionLine startedAt={startedAt} />);
    act(() => void vi.advanceTimersByTime(1000));
    const text = screen.getByTestId("working-session").textContent ?? "";
    expect(text).toContain("Working");
    expect(text).toMatch(/1m 0\ds/);
  });
});
