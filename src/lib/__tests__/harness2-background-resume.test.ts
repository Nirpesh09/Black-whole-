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
vi.mock("../guardian-auth.server", () => ({ guardianSecretOk: async () => false }));
vi.mock("../background-agent-jobs.server", () => ({ enqueueAgentJob: fixture.enqueue }));
vi.mock("../credits.server", () => ({ reserveRunCredits: fixture.reserve }));
vi.mock("../ai-router.server", () => ({}));
vi.mock("../best-provider.server", () => ({
  NO_HEALTHY_PROVIDER_MESSAGE: "Fixture did no inference",
}));
vi.mock("../usage-meter.server", () => ({}));

it("resumes the same stored Normal Agent run through the real POST handler", async () => {
  const projectId = "local-qa-build";
  const userId = "cf4ba42f-576a-46ec-a858-516f4acd5eb4";
  const runId = "550e8400-e29b-41d4-a716-446655440000";
  const token = "local-test-user-token";
  let state = "running";
  const seen: string[] = [];

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    seen.push(url.pathname);
    res.setHeader("Content-Type", "application/json");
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
      res.end(
        JSON.stringify([{ id: runId, user_id: userId, project_id: projectId, status: state }]),
      );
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
    vi.stubEnv("NORMAL_AGENT_INFERENCE", "omniroute");
    const response = await resume();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    const event = (await response.text()).trim();
    expect(event.startsWith("data: ")).toBe(true);
    expect(JSON.parse(event.slice(6))).toEqual({ runId, resumed: true });
    const route = ["/auth/v1/user", "/rest/v1/projects", "/rest/v1/games", "/rest/v1/agent_runs"];
    expect(seen).toEqual(route);

    state = "completed";
    expect((await resume()).status).toBe(409);
    expect(seen).toEqual([...route, ...route]);
    expect(fixture.enqueue).not.toHaveBeenCalled();
    expect(fixture.reserve).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
});
