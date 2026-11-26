import { describe, expect, it, vi } from "vitest";

const { admin } = vi.hoisted(() => ({ admin: { from: vi.fn() } }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: admin }));
import { agentRunsDb, getAgentRun } from "../agent-runs.server";
import { listOrphanedRuns } from "../agent-heal.server";

describe("background run database connection", () => {
  it("uses the shared endpoint/key-aware admin client", () => {
    expect(agentRunsDb()).toBe(admin);
  });
  it("reads run status through the shared connection", async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: { id: "run-1", status: "running" }, error: null });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    admin.from.mockReturnValue({ select: vi.fn().mockReturnValue({ eq }) });
    expect(await getAgentRun("run-1")).toEqual({ id: "run-1", status: "running" });
    expect(admin.from).toHaveBeenCalledWith("agent_runs");
    expect(eq).toHaveBeenCalledWith("id", "run-1");
  });
  it("uses that connection for orphan recovery reads", async () => {
    const row = { id: "orphan", progress: {}, updated_at: new Date(Date.now() - 60_000).toISOString() };
    const limit = vi.fn().mockResolvedValue({ data: [row], error: null });
    admin.from.mockReturnValue({ select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ order: vi.fn().mockReturnValue({ limit }) }) }) });
    expect(await listOrphanedRuns()).toEqual([row]);
    expect(limit).toHaveBeenCalledWith(40);
  });
});