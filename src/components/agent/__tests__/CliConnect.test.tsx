import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/**
 * Component-level regression tests for the CLI connection panel.
 *
 * The backend is MOCKED here: these assert the panel's own behaviour (what it
 * offers, what it calls, what it shows). They are not proof that a real CLI
 * connects — that needs the local script and a real pairing code.
 */

const listMock = vi.fn();
const connectMock = vi.fn();
const disconnectMock = vi.fn();
const mintMock = vi.fn();
const toastError = vi.fn();
const toastSuccess = vi.fn();

vi.mock("@/lib/cli-connections.functions", () => ({
  listCliConnections: () => listMock(),
  connectCli: (args: unknown) => connectMock(args),
  disconnectCli: (args: unknown) => disconnectMock(args),
  createCliPairCode: () => mintMock(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/hooks/useSubscription", () => ({
  useSubscription: () => ({ isPro: true, isPremium: false }),
}));
vi.mock("@/components/identity/user-identity", () => ({
  useIdentity: () => ({ tier: "owner" }),
}));
vi.mock("sonner", () => ({
  toast: {
    error: (...a: unknown[]) => toastError(...a),
    success: (...a: unknown[]) => toastSuccess(...a),
    info: vi.fn(),
  },
}));

import { CliConnect } from "../CliConnect";

const wrap = (ui: React.ReactNode) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
};

beforeEach(() => {
  vi.clearAllMocks();
  listMock.mockResolvedValue([]);
});

describe("CliConnect", () => {
  it("evaluates the module and renders every provider card", async () => {
    wrap(<CliConnect />);
    expect(await screen.findByText("Codex CLI")).toBeTruthy();
    expect(screen.getByText("Antigravity")).toBeTruthy();
    expect(screen.getByText("Cortex")).toBeTruthy();
  });

  it("offers one-click pairing and keeps the manual fallback", async () => {
    wrap(<CliConnect />);
    await screen.findByText("Codex CLI");
    fireEvent.click(screen.getAllByRole("button", { name: "Connect" })[0]);
    expect(await screen.findByText("Connect automatically")).toBeTruthy();
    expect(screen.getByText("Or paste a token manually")).toBeTruthy();
  });

  it("mints a pairing code through the backend and shows the command", async () => {
    mintMock.mockResolvedValue({
      code: "v1.user.9999999999999.sig",
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    });
    wrap(<CliConnect />);
    await screen.findByText("Codex CLI");
    fireEvent.click(screen.getAllByRole("button", { name: "Connect" })[0]);
    fireEvent.click(await screen.findByText("Connect automatically"));

    await waitFor(() => expect(mintMock).toHaveBeenCalledTimes(1));
    const command = await screen.findByText(/curl -fsSL .*cli\/connect\.sh/);
    expect(command.textContent).toContain("v1.user.9999999999999.sig");
    expect(command.textContent).toContain("codex");
    expect(screen.getByText(/Waiting for your machine/)).toBeTruthy();
  });

  it("surfaces a pairing failure instead of pretending it worked", async () => {
    mintMock.mockRejectedValue(new Error("Only the owner can connect a CLI"));
    wrap(<CliConnect />);
    await screen.findByText("Codex CLI");
    fireEvent.click(screen.getAllByRole("button", { name: "Connect" })[0]);
    fireEvent.click(await screen.findByText("Connect automatically"));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("Only the owner can connect a CLI"),
    );
    expect(screen.queryByText(/curl -fsSL/)).toBeNull();
  });

  it("still connects with a pasted token when pairing is not used", async () => {
    connectMock.mockResolvedValue({ models: ["gpt-5.1-codex"] });
    wrap(<CliConnect />);
    await screen.findByText("Codex CLI");
    fireEvent.click(screen.getAllByRole("button", { name: "Connect" })[0]);
    fireEvent.click(await screen.findByText("Or paste a token manually"));

    const box = document.querySelector("textarea") as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "pasted-token-value" } });
    fireEvent.click(screen.getByText("Connect with token"));

    await waitFor(() =>
      expect(connectMock).toHaveBeenCalledWith({
        data: { cli: "codex", token: "pasted-token-value" },
      }),
    );
  });

  it("shows a connected provider with its models and a disconnect action", async () => {
    listMock.mockResolvedValue([
      { cli: "codex", models: ["gpt-5.1-codex", "gpt-5-codex"], account: "pro" },
    ]);
    wrap(<CliConnect />);
    expect(await screen.findByText(/2 models · pro/)).toBeTruthy();
    expect(screen.getByText("Disconnect")).toBeTruthy();
  });
});
