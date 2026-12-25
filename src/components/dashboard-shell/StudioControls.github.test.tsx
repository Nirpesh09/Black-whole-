// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="#">{children}</a>,
}));
vi.mock("@/components/dashboard-v3/command-palette", () => ({ openCommandPalette: vi.fn() }));
vi.mock("@/components/ui/RectanglePromptBar", () => ({
  BUILD_TYPE_OPTIONS: [{ id: "web", label: "Website" }],
}));
import { StudioControls } from "./StudioControls";
afterEach(cleanup);
describe("dashboard GitHub import entry", () => {
  it("opens the project actions plus menu and invokes the genuine import action", () => {
    const onGithub = vi.fn();
    render(
      <StudioControls
        type="web"
        os={"windows"}
        mode={"build"}
        selectType={vi.fn()}
        selectOs={vi.fn()}
        selectMode={vi.fn()}
        onMission={vi.fn()}
        onChat={vi.fn()}
        onGame={vi.fn()}
        onGithub={onGithub}
        onPlan={vi.fn()}
        planFirst={false}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Project actions" }));
    fireEvent.click(screen.getByRole("button", { name: "Import from GitHub" }));
    expect(onGithub).toHaveBeenCalledTimes(1);
  });
});
