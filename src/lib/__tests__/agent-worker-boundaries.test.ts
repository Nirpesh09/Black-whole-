import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  run: vi.fn(),
  db: vi.fn(),
  health: vi.fn(),
  sweep: vi.fn(),
  user: vi.fn(),
  project: vi.fn(),
  worker: vi.fn(),
  probe: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
}));
vi.mock("../agent-runs.server", () => ({
  agentRunsDb: mocks.db,
  getAgentRun: mocks.run,
  updateAgentRun: async () => null,
  markStaleRunsFailed: async () => 0,
}));
vi.mock("../background-agent-jobs.server", () => ({
  workerOrigin: () => "https://blackwhole.online",
}));
vi.mock("../guardian-auth.server", () => ({ drainGuardianSecret: async () => "mock-guardian" }));
vi.mock("../ai-health.server", () => ({ refreshProviderHealthIfDue: mocks.health }));
vi.mock("../rate-limit-shared.server", () => ({
  checkRateLimitShared: async () => ({ ok: true }),
}));
vi.mock("../rate-limit", () => ({
  sweepRateLimitBuckets: () => {},
  rateLimited: () => new Response(null, { status: 429 }),
}));
vi.mock("../supabase-endpoint.server", () => ({ configuredServiceRoleKey: () => "mock-worker" }));
vi.mock("../agent-auth.server", () => ({
  userClientFromRequest: () => ({ auth: { getUser: mocks.user }, from: mocks.project }),
}));
vi.mock("../moderation.server", () => ({ isAccountBlocked: async () => false }));
vi.mock("../durable-agent.server", () => ({
  DURABLE_TABLE: "durable_runs",
  appendEvent: async () => null,
  chainNext: async () => null,
  runSliceLoop: mocks.worker,
  isValidSweep: async () => false,
  getRun: async () => null,
  runSlice: async () => null,
}));
vi.mock("../agent-ai.server", () => ({ geminiModel: () => ({}) }));
vi.mock("ai", () => ({ generateText: mocks.probe }));
import { Route as Heal } from "../../routes/api/agent-heal";
import { Route as Scheduler } from "../../routes/api/agent-scheduler";
import { Route as Durable } from "../../routes/api/agent-durable";
import { schedulerSecretMatches } from "../agent-scheduler-auth.server";
type Handler = (arg: { request: Request }) => Promise<Response>;
const post = (route: unknown) =>
  (route as { options: { server: { handlers: { POST: Handler } } } }).options.server.handlers.POST;
const req = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://caller-origin.example.test/api/agent-heal", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", ...headers },
  });
const run = {
  id: "run",
  project_id: "project",
  status: "running",
  updated_at: "2000-01-01T00:00:00Z",
  progress: {},
};
const query = (data: unknown) => {
  const q = {
    select: () => q,
    eq: vi.fn(() => q),
    order: () => q,
    limit: () => Promise.resolve({ data, error: null }),
    maybeSingle: () => Promise.resolve({ data, error: null }),
  };
  return q;
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AGENT_SCHED_SECRET", "mock-scheduler");
  mocks.db.mockImplementation(() => ({ from: () => query([run]) }));
  mocks.run.mockResolvedValue(run);
  mocks.health.mockResolvedValue(null);
  mocks.user.mockResolvedValue({ data: { user: { id: "owner" } } });
  mocks.project.mockImplementation(() => query(null));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("worker-only endpoints and durable ownership", () => {
  it("both healing entry points reject public requests without touching DB or paid probes", async () => {
    expect((await post(Heal)({ request: req({}) })).status).toBe(401);
    expect((await post(Scheduler)({ request: req({}) })).status).toBe(401);
    expect(mocks.db).not.toHaveBeenCalled();
    expect(mocks.health).not.toHaveBeenCalled();
    expect(schedulerSecretMatches("é", "a")).toBe(false);
  });
  it("authorized healer always uses server-configured destination and forbids redirects", async () => {
    const fetch = vi.fn(async (_url: string, _options: RequestInit) => new Response("done"));
    vi.stubGlobal("fetch", fetch);
    for (const route of [Heal, Scheduler])
      expect(
        (await post(route)({ request: req({}, { "x-sweep-key": "mock-scheduler" }) })).status,
      ).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [url, options] of fetch.mock.calls) {
      expect(url).toBe("https://blackwhole.online/api/agent-background");
      expect(options.redirect).toBe("error");
      expect((options.headers as Record<string, string>)["x-guardian-secret"]).toBe(
        "mock-guardian",
      );
    }
  });
  it("durable probe rejects public callers before the AI SDK is reached", async () => {
    expect((await post(Durable)({ request: req({ action: "probe" }) })).status).toBe(401);
    expect(mocks.probe).not.toHaveBeenCalled();
  });
  it("durable creation rejects invalid or unowned project without inserting or running AI", async () => {
    expect(
      (
        await post(Durable)({
          request: req({ action: "create", projectId: "bad", goal: "example" }),
        })
      ).status,
    ).toBe(422);
    const ownedQuery = query(null);
    mocks.project.mockReturnValue(ownedQuery);
    expect(
      (
        await post(Durable)({
          request: req({
            action: "create",
            projectId: "00000000-0000-4000-8000-000000000001",
            goal: "example",
          }),
        })
      ).status,
    ).toBe(404);
    expect(ownedQuery.eq).toHaveBeenCalledWith("user_id", "owner");
    expect(mocks.worker).not.toHaveBeenCalled();
  });
});
