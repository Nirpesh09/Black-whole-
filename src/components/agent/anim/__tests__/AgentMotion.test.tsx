import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { AgentCollapse, ChevronRotate, BreathingDot, useLiveScroll } from "../AgentMotion";
import { renderHook } from "@testing-library/react";

describe("AgentCollapse", () => {
  it("opens to 1fr and collapses to 0fr without unmounting content", () => {
    const { container, rerender } = render(
      <AgentCollapse open>
        <p>tool output</p>
      </AgentCollapse>,
    );
    const grid = container.firstElementChild as HTMLElement;
    expect(grid.style.gridTemplateRows).toBe("1fr");
    expect(grid.style.transition).toContain("220ms");

    rerender(
      <AgentCollapse open={false}>
        <p>tool output</p>
      </AgentCollapse>,
    );
    expect(grid.style.gridTemplateRows).toBe("0fr");
    expect(grid.style.transition).toContain("180ms");
    // Content stays mounted: collapsing must never reset disclosure state.
    expect(screen.getByText("tool output")).toBeTruthy();
  });
});

describe("ChevronRotate", () => {
  it("rotates rather than swapping glyphs", () => {
    const { container, rerender } = render(<ChevronRotate open />);
    const el = container.firstElementChild as HTMLElement;
    expect(el.style.transform).toContain("rotate(0deg)");
    rerender(<ChevronRotate open={false} />);
    expect(el.style.transform).toContain("rotate(-90deg)");
    expect(el.style.transition).toContain("200ms");
  });
});

describe("BreathingDot", () => {
  it("only animates while the run is active", () => {
    const { container, rerender } = render(<BreathingDot active />);
    const dot = container.firstElementChild as HTMLElement;
    expect(dot.style.animation).toContain("1500ms");
    rerender(<BreathingDot active={false} />);
    // A settled run keeps no stale indicator at all.
    expect(container.firstElementChild).toBeNull();
  });
});

describe("useLiveScroll", () => {
  const makeEl = (scrollHeight: number, scrollTop: number, clientHeight: number) => {
    const el = document.createElement("div");
    Object.defineProperty(el, "scrollHeight", { value: scrollHeight, configurable: true });
    Object.defineProperty(el, "clientHeight", { value: clientHeight, configurable: true });
    el.scrollTop = scrollTop;
    el.scrollTo = vi.fn() as unknown as typeof el.scrollTo;
    return el;
  };

  it("anchors to the live edge while the reader follows", () => {
    const el = makeEl(1000, 500, 500);
    const ref = { current: el };
    const { rerender } = renderHook(({ d }) => useLiveScroll(ref, [d]), {
      initialProps: { d: 0 },
    });
    rerender({ d: 1 });
    expect(el.scrollTop).toBe(1000);
  });

  it("preserves the reader's position once they scroll away", () => {
    const el = makeEl(4000, 200, 500);
    const ref = { current: el };
    const { result, rerender } = renderHook(({ d }) => useLiveScroll(ref, [d]), {
      initialProps: { d: 0 },
    });
    // The reader scrolls up: the hook records intent on the real scroll event.
    act(() => {
      // The reader scrolls up, then the browser reports the position.
      el.scrollTop = 200;
      el.dispatchEvent(new Event("scroll"));
    });
    expect(result.current.following).toBe(false);
    el.scrollTop = 200;
    rerender({ d: 1 });
    expect(el.scrollTop).toBe(200);
  });

  it("jumps to live on demand", () => {
    const el = makeEl(4000, 200, 500);
    const ref = { current: el };
    const { result } = renderHook(() => useLiveScroll(ref, [0]));
    act(() => result.current.jumpToLive());
    expect(el.scrollTo).toHaveBeenCalledWith({ top: 4000, behavior: "smooth" });
    expect(result.current.following).toBe(true);
  });
});
