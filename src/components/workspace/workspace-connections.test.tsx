import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { requestedServices, serviceConfigured } from "./workspace-connections";
import { useConnectionGate } from "./ConnectionGate";
import type { ConnectionSnapshot } from "@/lib/agent-connectors.functions";

const fake = vi.hoisted(() => ({ connected: false, fail: false }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/agent-connectors.functions", () => ({
  getAgentConnections: async () => {
    if (fake.fail) throw new Error("offline");
    return { integrations: { resend: fake.connected } };
  },
  CONNECTOR_META: { resend: { label: "Resend", action: "send email" } },
}));
vi.mock("@/lib/project-secrets.functions", () => ({
  getProjectEnvKeys: async () => ({ secretKeys: [], configs: [] }),
}));

describe("normal workspace connection requests", () => {
  beforeEach(() => {
    fake.connected = false;
    fake.fail = false;
  });
  it("distinguishes a build integration from a question or mock-up", () => {
    expect(requestedServices("Build a checkout mockup with Stripe")).toEqual([]);
    expect(requestedServices("How can I use Stripe?")).toEqual([]);
    expect(requestedServices("Add a resend button")).toEqual([]);
    expect(requestedServices("Build a form to send order confirmation emails")).toEqual(["resend"]);
    expect(requestedServices("Send confirmation emails via SendGrid")).toEqual(["sendgrid"]);
    expect(requestedServices("Deploy to Render")).toEqual(["render"]);
    expect(requestedServices("Connect Supabase and use Stripe")).toEqual(
      expect.arrayContaining(["supabase", "stripe"]),
    );
  });
  it("requires the project's own database configuration", () => {
    const snap: ConnectionSnapshot = {
      github: { connected: false, username: null },
      stripe: false,
      notion: false,
      linear: false,
      telegram: { connected: false, username: null },
      integrations: { supabase: true },
    };
    const env = {
      configs: [{ key: "SUPABASE_URL", value: "https://example.invalid" }],
      secretKeys: [] as string[],
    };
    expect(serviceConfigured("supabase", snap, env)).toBe(false);
    env.secretKeys.push("SUPABASE_ANON_KEY");
    expect(serviceConfigured("supabase", snap, env)).toBe(true);
    expect(serviceConfigured("render", snap, env)).toBe(false);
  });
  const draft = { text: "Send order confirmation emails via Resend" };
  function mount() {
    const sent = vi.fn(),
      restore = vi.fn();
    function Form() {
      const gate = useConnectionGate("abc", restore);
      return (
        <>
          {gate.dialog}
          <button
            onClick={async () => {
              if (await gate.beforeSend(draft)) sent(draft);
            }}
          >
            Start
          </button>
        </>
      );
    }
    const view = render(<Form />);
    fireEvent.click(screen.getByText("Start"));
    return { sent, restore, ...view };
  }
  it("holds one request through setup, retries on return and releases exactly once", async () => {
    const { sent } = mount();
    const link = await screen.findByRole("link", { name: /Open Resend/ });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(link.getAttribute("href")).toBe(
      "/workspace/abc/settings?section=integrations&provider=resend",
    );
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    fireEvent.focus(window);
    await screen.findByText(/Still waiting/);
    expect(sent).not.toHaveBeenCalled();
    fake.connected = true;
    await act(async () => {
      fireEvent.focus(window);
      fireEvent(document, new Event("visibilitychange"));
    });
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    expect(sent).toHaveBeenCalledWith(draft);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("keeps a request unsent when a check fails and restores it on cancel", async () => {
    fake.fail = true;
    const { sent, restore } = mount();
    await screen.findByText("Connection check unavailable");
    fireEvent.click(screen.getByText("Back to prompt"));
    expect(restore).toHaveBeenCalledWith(draft);
    expect(sent).not.toHaveBeenCalled();
  });
  it("does not send from an unmounted workspace", async () => {
    const { sent, unmount } = mount();
    await screen.findByText("Connect Resend");
    unmount();
    fake.connected = true;
    fireEvent.focus(window);
    expect(sent).not.toHaveBeenCalled();
  });
});
