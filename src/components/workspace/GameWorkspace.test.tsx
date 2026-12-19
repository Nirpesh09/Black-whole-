import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { GameWorkspace } from "./GameWorkspace";
import { PREVIEW_ERROR_MESSAGE } from "@/lib/preview-error-bridge";

vi.mock("@tanstack/react-router", () => ({ Link: "a" }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useQuery: () => ({ data: [{ path: "game.js", content: "startGame()" }] }),
}));
vi.mock("@/lib/games.functions", () => ({ publishGame: vi.fn() }));
vi.mock("@/lib/projects.functions", () => ({ listProjectFiles: vi.fn() }));
vi.mock("@/components/cosmic/user-menu", () => ({ UserMenu: () => null }));
vi.mock("@/components/agent/run/ConsolePanel", () => ({ ConsolePanel: () => null }));
vi.mock("./ShareDialog", () => ({ ShareDialog: () => null }));
vi.mock("./GameSwitcher", () => ({ GameSwitcher: () => null }));
vi.mock("./BuildChat", () => ({
  BuildChat: ({ initialPrompt }: { initialPrompt: string }) => (
    <textarea aria-label="Draft" defaultValue={initialPrompt} />
  ),
}));

it("keeps the chat and playtest mounted and accepts errors only from the sandboxed game", async () => {
  const props = {
    projectId: "fixture",
    projectName: "Ridge",
    game: { id: "demo", title: "Ridge" },
    initialPrompt: "Build a track",
    onSite: vi.fn(),
  };
  const { rerender } = render(<GameWorkspace {...props} html="" />);
  const input = screen.getByLabelText("Draft");
  fireEvent.change(input, { target: { value: "Add another turn" } });
  expect(screen.getByRole("button", { name: "Publish" }).hasAttribute("disabled")).toBe(true);
  rerender(<GameWorkspace {...props} html="<html><body><canvas></canvas></body></html>" />);
  const player = () => document.querySelector<HTMLIFrameElement>('iframe[title="Ridge"]');
  await waitFor(() => expect(player()).toBeTruthy());
  const frame = player()!;
  expect(frame.getAttribute("sandbox")).toBe("allow-scripts allow-pointer-lock");
  expect(screen.getByRole("button", { name: "Play" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Files" }));
  expect(screen.getByText("startGame()")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Chat" }));
  expect((input as HTMLTextAreaElement).value).toBe("Add another turn");
  expect(screen.getByLabelText("Draft")).toBe(input);
  expect(player()).toBe(frame);
  const data = {
    type: PREVIEW_ERROR_MESSAGE,
    error: { kind: "runtime", message: "Track unavailable" },
  };
  fireEvent(window, new MessageEvent("message", { origin: "null", source: window, data }));
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent(
    window,
    new MessageEvent("message", { origin: "null", source: frame.contentWindow, data }),
  );
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Track unavailable"));
  expect(screen.getByRole("button", { name: "Publish" }).hasAttribute("disabled")).toBe(true);
});
