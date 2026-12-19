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
  controlSandboxComputer: vi.fn(),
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

it("takes control from a screenshot in one click, sends text to the joined sandbox and releases it", async () => {
  const { controlSandboxComputer } = await import("@/lib/superagent-browser.functions");
  const frame = "data:image/jpeg;base64,AA==";
  start.mockResolvedValueOnce({
    driver: "sandbox",
    sessionId: "owned-session",
    takeover: false,
    liveUrl: null,
    frame,
  } as unknown as Awaited<ReturnType<typeof start>>);
  vi.mocked(controlSandboxComputer).mockResolvedValue({
    sessionId: "owned-session",
    frame,
    takeover: true,
  });
  render(<LiveBrowser pages={[{ url: "https://example.org", title: "Example" }]} />);
  fireEvent.click(screen.getByText("Take control"));
  const input = await screen.findByLabelText("Remote keyboard");
  expect(controlSandboxComputer).toHaveBeenCalledWith({
    data: { sessionId: "owned-session", input: { op: "take" } },
  });
  fireEvent.change(input, { target: { value: "demo" } });
  fireEvent.click(screen.getByText("Send text"));
  await waitFor(() => expect((input as HTMLInputElement).value).toBe(""));
  expect(controlSandboxComputer).toHaveBeenCalledWith({
    data: { sessionId: "owned-session", input: { op: "text", text: "demo" } },
  });
  vi.mocked(controlSandboxComputer).mockResolvedValueOnce({
    sessionId: "owned-session",
    frame: null,
    takeover: false,
  });
  fireEvent.click(screen.getByText("Release to agent"));
  await waitFor(() => expect(screen.queryByLabelText("Remote keyboard")).toBeNull());
});
