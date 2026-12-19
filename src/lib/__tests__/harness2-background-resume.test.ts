// @vitest-environment node
import { once } from "node:events";
import { createServer } from "node:http";
import { expect, it, vi } from "vitest";
import { Route } from "../../routes/api/agent-background";

const fixture = vi.hoisted(() => ({
  origin: "",
  anon: "local-public-fixture",
  service: "local-service-fixture",
  enqueue: vi.fn(),
  reserve: vi.fn(),
  settle: vi.fn(async () => {}),
  refund: vi.fn(async () => {}),
  queued: null as unknown,
  token: "local-authorized-worker-fixture",
}));

// Keep both real Supabase clients and the route's normal auth/ownership checks.
// Only their endpoints/auth material and unrelated services are replaced.
vi.mock("../supabase-endpoint.server", () => ({
  configuredSupabasePair: () => ({ url: fixture.origin, key: fixture.anon, own: true }),
}));
vi.mock("../../integrations/supabase/client.server", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  return {
    supabaseAdmin: {
      from: (table: string) =>
        createClient(fixture.origin, fixture.service, {
          auth: { persistSession: false, autoRefreshToken: false },
        }).from(table),
    },
  };
});
vi.mock("../rate-limit-shared.server", () => ({
  checkRateLimitShared: async () => ({ ok: true }),
}));
vi.mock("../guardian-auth.server", () => ({
  guardianSecretOk: async () => false,
  drainGuardianSecret: async () => "fixture-guardian",
  derivedGuardianSecret: async () => null,
}));
vi.mock("../background-agent-jobs.server", () => ({
  enqueueAgentJob: fixture.enqueue,
  readWorkerJob: async (request: Request, kind: string) =>
    request.headers.get("x-agent-job-token") === fixture.token && kind === "build"
      ? fixture.queued
      : null,
  holdAgentWorker: (work: () => Promise<Response>) => work(),
}));
vi.mock("../credits.server", () => ({
  reserveRunCredits: fixture.reserve,
  settleRunCredits: fixture.settle,
  refundRunCredits: fixture.refund,
}));
vi.mock("../ai-router.server", () => ({ ROUTE_PRICES: { build: 2 } }));
vi.mock("../best-provider.server", () => ({
  NO_HEALTHY_PROVIDER_MESSAGE: "Fixture did no inference",
}));
vi.mock("../usage-meter.server", () => ({ meterRunUsage: async () => {} }));

// Candidate is a QA-only evidence adapter, not part of the live route. All
// version facts are controlled by the fixture, not supplied by a model.
function candidateAllowsVerified(
  revision: string,
  checksRevision: string,
  previewRevision: string,
) {
  return revision.length > 0 && revision === checksRevision && revision === previewRevision;
}

it.each([
  {
    name: "current worker with a fresh preview",
    variant: "current",
    previewRevision: "r2",
    expected: "completed",
  },
  {
    name: "current worker receives stale preview metadata",
    variant: "current",
    previewRevision: "r1",
    expected: "completed",
  },
  {
    name: "candidate keeps success for a fresh preview",
    variant: "candidate",
    previewRevision: "r2",
    expected: "completed",
  },
  {
    name: "candidate refuses a stale preview",
    variant: "candidate",
    previewRevision: "r1",
    expected: "failed",
  },
])(
  "$name",
  async ({ variant, previewRevision, expected }) => {
    vi.clearAllMocks();
    const projectId = "local-qa-build";
    const userId = "cf4ba42f-576a-46ec-a858-516f4acd5eb4";
    const runId = "550e8400-e29b-41d4-a716-446655440000";
    const token = "local-test-user-token";
    const run = {
      id: runId,
      user_id: userId,
      project_id: projectId,
      status: "running",
      route_class: "build",
      updated_at: "2026-01-01T00:00:00.000Z",
      progress: {} as Record<string, unknown>,
      timeline: [] as string[],
    };
    let buildRequests = 0;
    const seen: string[] = [];

    const server = createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      seen.push(url.pathname);
      res.setHeader("Content-Type", "application/json");
      if (req.method === "POST" && url.pathname === "/api/build-chat") {
        buildRequests++;
        if (
          req.headers["x-guardian-run-id"] !== runId ||
          req.headers["x-guardian-secret"] !== "fixture-guardian"
        ) {
          res.writeHead(400).end("{}");
          return;
        }
        const summary = {
          type: "data-summary",
          data: {
            added: 1,
            commandsRun: 1,
            checksOk: true,
            filesChanged: [{ path: "index.html" }],
            projectFiles: [{ path: "index.html" }],
            preview: { ready: true },
          },
        };
        const evidence =
          variant === "candidate" && !candidateAllowsVerified("r2", "r2", previewRevision)
            ? {
                type: "data-run-error",
                data: { message: "Preview was not verified for the current revision." },
              }
            : summary;
        res.setHeader("Content-Type", "text/event-stream");
        res.end("data: " + JSON.stringify(evidence) + "\n\ndata: [DONE]\n\n");
        return;
      }
      if (
        req.method === "PATCH" &&
        url.pathname === "/rest/v1/agent_runs" &&
        req.headers.apikey === fixture.service &&
        url.searchParams.get("id") === "eq." + runId
      ) {
        const matchesStatus =
          !url.searchParams.has("status") || url.searchParams.get("status") === "eq." + run.status;
        const matchesDate =
          !url.searchParams.has("updated_at") ||
          url.searchParams.get("updated_at") === "eq." + run.updated_at;
        const matchesDrain =
          !url.searchParams.has("progress->>drainId") ||
          url.searchParams.get("progress->>drainId") === "eq." + String(run.progress.drainId);
        if (!(matchesStatus && matchesDate && matchesDrain)) {
          res.end("[]");
          return;
        }
        let raw = "";
        for await (const data of req) raw += String(data);
        Object.assign(run, JSON.parse(raw));
        res.end(JSON.stringify([{ id: runId }]));
        return;
      }
      if (req.method !== "GET") {
        res.writeHead(405).end("{}");
        return;
      }
      const isUser =
        req.headers.authorization === "Bearer " + token && req.headers.apikey === fixture.anon;
      if (url.pathname === "/auth/v1/user" && isUser) {
        res.end(JSON.stringify({ id: userId, aud: "authenticated" }));
        return;
      }
      if (
        url.pathname === "/rest/v1/projects" &&
        isUser &&
        url.searchParams.get("id") === "eq." + projectId &&
        url.searchParams.get("user_id") === "eq." + userId
      ) {
        res.end(JSON.stringify([{ id: projectId }]));
        return;
      }
      if (
        url.pathname === "/rest/v1/games" &&
        isUser &&
        url.searchParams.get("project_id") === "eq." + projectId
      ) {
        res.end("[]");
        return;
      }
      if (
        url.pathname === "/rest/v1/agent_runs" &&
        req.headers.apikey === fixture.service &&
        url.searchParams.get("id") === "eq." + runId
      ) {
        res.end(JSON.stringify([run]));
        return;
      }
      res.writeHead(400).end("{}");
    });

    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No fixture port");
    fixture.origin = "http://127.0.0.1:" + address.port;
    const realFetch = globalThis.fetch;
    const strictFetch: typeof fetch = (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.origin !== fixture.origin) throw new Error("Fixture cannot call another origin");
      return realFetch(input, { ...init, redirect: "error" });
    };
    const post = (
      Route.options as unknown as {
        server: { handlers: { POST(input: { request: Request }): Promise<Response> } };
      }
    ).server.handlers.POST;
    const resume = () =>
      post({
        request: new Request(fixture.origin + "/api/agent-background", {
          method: "POST",
          headers: { authorization: "Bearer " + token, "content-type": "application/json" },
          body: JSON.stringify({ projectId, resumeRunId: runId, normalBuilder: true }),
        }),
      });

    try {
      vi.stubGlobal("fetch", strictFetch);
      // Supabase initializes Realtime on CI Node 20, but this fixture is HTTP-only.
      vi.stubGlobal(
        "WebSocket",
        class {
          constructor() {
            throw new Error("Realtime is not allowed in this HTTP-only fixture");
          }
        },
      );
      vi.stubEnv("NORMAL_AGENT_INFERENCE", "omniroute");
      const response = await resume();
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/event-stream");
      const event = (await response.text()).trim();
      expect(event.startsWith("data: ")).toBe(true);
      expect(JSON.parse(event.slice(6))).toEqual({ runId, resumed: true });
      const route = ["/auth/v1/user", "/rest/v1/projects", "/rest/v1/games", "/rest/v1/agent_runs"];
      expect(seen).toEqual(route);

      run.status = "completed";
      expect((await resume()).status).toBe(409);
      expect(seen).toEqual([...route, ...route]);
      expect(fixture.enqueue).not.toHaveBeenCalled();
      expect(fixture.reserve).not.toHaveBeenCalled();

      run.status = "running";
      fixture.queued = {
        id: runId,
        user_id: userId,
        kind: "build",
        worker_origin: fixture.origin,
        request_body: {
          projectId,
          normalBuilder: true,
          messages: [{ role: "user", content: "Build a fixture" }],
        },
      };
      const result = await post({
        request: new Request(fixture.origin + "/api/agent-background", {
          method: "POST",
          headers: { "x-agent-job-token": fixture.token },
        }),
      });
      expect(result.status).toBe(200);
      expect(await result.json()).toEqual({ ok: true });
      expect(run.status).toBe(expected);
      expect(buildRequests).toBe(1);
      if (expected === "completed") {
        expect(run.timeline).toContain("✓ Run complete");
        expect(fixture.settle).toHaveBeenCalledTimes(1);
        expect(fixture.settle).toHaveBeenCalledWith(runId);
        expect(fixture.refund).not.toHaveBeenCalled();
      } else {
        expect(run.timeline).not.toContain("✓ Run complete");
        expect(run.timeline.join(" ")).toContain("Preview was not verified");
        expect(fixture.refund).toHaveBeenCalledTimes(1);
        expect(fixture.refund).toHaveBeenCalledWith(runId);
        expect(fixture.settle).not.toHaveBeenCalled();
      }
      expect(fixture.reserve).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      server.closeAllConnections();
      await new Promise<void>((done) => server.close(() => done()));
    }
  },
  10_000,
);
