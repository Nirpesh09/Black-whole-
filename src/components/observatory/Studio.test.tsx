// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Studio } from "./Studio";
vi.mock("./Space", () => ({ Space: () => null }));
const props = {
  name: "Test user",
  projects: [],
  retry: vi.fn(),
  open: vi.fn(),
  signOut: vi.fn(),
  edit: vi.fn(),
  create: vi.fn(),
};
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("scrollTo", vi.fn());
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("Signed-in studio", () => {
  it("plays before the composer for each new sign-in and can be replayed", () => {
    const { unmount } = render(<Studio {...props} session="user|one" />);
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(screen.getByText("Continue"));
    expect(screen.getByRole("heading").textContent).toContain("Normal Agent");
    fireEvent.click(screen.getByText("Continue"));
    fireEvent.click(screen.getByText("Open dashboard"));
    unmount();
    const second = render(<Studio {...props} session="user|one" />);
    expect(screen.queryByText("Skip intro")).toBeNull();
    fireEvent.click(screen.getByText("Replay intro"));
    fireEvent.click(screen.getByText("Skip intro"));
    second.unmount();
    render(<Studio {...props} session="user|two" />);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("Skip intro")).toBeTruthy();
  });
  it("keeps the homepage prompt through the tour and only submits on request", async () => {
    const pending = vi.fn(() => "A tea shop");
    render(<Studio {...props} pending={pending} session="user|one" />);
    expect(pending).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Skip intro"));
    expect(screen.getByDisplayValue("A tea shop")).toBeTruthy();
    expect(props.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText("Start building"));
    await waitFor(() => expect(props.create).toHaveBeenCalledWith("A tea shop", "Website"));
  });
  it("keeps a failed brief editable and stops duplicate requests", async () => {
    props.create.mockRejectedValueOnce(new Error("Please retry"));
    render(<Studio {...props} session="user|one" />);
    fireEvent.click(screen.getByText("Skip intro"));
    fireEvent.change(screen.getByLabelText("Project description"), {
      target: { value: "A bakery" },
    });
    const button = screen.getByLabelText("Start building");
    fireEvent.click(button);
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(props.create).toHaveBeenCalledTimes(1);
    expect(screen.getByDisplayValue("A bakery")).toBeTruthy();
  });
});
