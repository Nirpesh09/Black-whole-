import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { LiveBrowser } from "./LiveBrowser";

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/components/ads/AdStrip", () => ({ AdStrip: () => null }));
const { start, control } = vi.hoisted(() => ({
  start: vi.fn(async () => ({
    sessionId: "session",
    liveUrl: "https://app.hyperbrowser.ai/live?token=fixture",
    takeover: false,
  })),
  control: vi.fn(async ({ data }: { data: { action: string } }) => ({
    takeover: data.action === "take",
  })),
}));
vi.mock("@/lib/superagent-browser.functions", () => ({
  startBrowserComputer: start,
  controlBrowserComputer: control,
}));

it("opens a computer with no previous tool call and enables keyboard focus only on takeover", async () => {
  render(<LiveBrowser pages={[]} />);
  expect(start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Start or join computer"));
  const frame = await screen.findByTitle(/Live browser:/);
  expect(frame.tabIndex).toBe(-1);
  fireEvent.click(screen.getByText("Take control"));
  await waitFor(() => expect(frame.tabIndex).toBe(0));
  expect(control).toHaveBeenCalledWith({ data: { action: "take", sessionId: "session" } });
  fireEvent.click(screen.getByText("Release to agent"));
  await waitFor(() => expect(frame.tabIndex).toBe(-1));
  fireEvent.click(screen.getByText("End session"));
  await waitFor(() => expect(screen.queryByTitle(/Live browser:/)).toBeNull());
});
