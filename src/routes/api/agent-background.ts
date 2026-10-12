// Background agent runs: the agent keeps working server-side even after the
// client disconnects (tab closed, app backgrounded).
//
// How it works:
//   POST /api/agent-background  -> creates an agent_runs record, then returns
//      an SSE stream whose first line carries { runId }. The stream stays
//      open for the whole run and the drain runs INSIDE the POST request:
//      Lovable kills work that is merely void-ed after the handler returns
//      (found live 2026-10-12: the detached drain never made its fetch, so
//      every run froze at "Starting..."). Progress is flushed to agent_runs;
//      the poll path renders from agent_runs alone.
//   GET  /api/agent-background?runId=...        -> run status + timeline
//   GET  /api/agent-background?projectId=...   -> recent runs (for resume)
//   PATCH /api/agent-background?runId=...      -> { status: "stopped" }
//
// The client polls GET. Closing the tab closes the SSE mirror, but the drain
// keeps writing progress to agent_runs for as long as the server request
// context lives; on failure or silence the client and the stale-run sweeper
// surface a real error instead of an infinite spinner.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { err, readJsonBody } from "@/lib/api";
import {
  createAgentRun,
  updateAgentRun,
  getAgentRun,
  getActiveRun,
  listProjectRuns,
  markStaleRunsFailed,
} from "@/lib/agent-runs.server";

const bgBodySchema = z.object({
  messages: z.array(z.unknown()).min(1),
  projectId: z.string().min(1).max(100),
  model: z.string().max(200).optional(),
  powerMode: z.boolean().optional(),
  mode: z.enum(["build", "plan"]).optional(),
  reasoning: z.enum(["standard", "deep", "expert"]).optional(),
});

function getOrigin(request: Request): string {
  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "localhost";
  return `${proto}://${host}`;
}

function extractPromptText(messages: unknown[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i] as { role?: string; parts?: Array<{ type?: string; text?: string }> };
    if (m?.role !== "user") continue;
    const t = (m.parts ?? []).find((p) => p?.type === "text" && p.text?.trim());
    if (t?.text) return t.text;
  }
  return "(empty prompt)";
}

/** Map a UIMessageStream SSE event to a human-readable timeline line. */
function mapStreamEvent(evt: { type?: string; data?: unknown; toolName?: string; input?: unknown }): string | null {
  const t = evt?.type;
  if (!t) return null;
  const d = (evt.data ?? {}) as Record<string, unknown>;
  switch (t) {
    case "data-classify":
      return `✓ Understood: ${String(d.label ?? d.intent ?? "working")}`;
    case "data-summary": {
      const files = Number(d.added ?? 0) + Number(d.modified ?? 0) + Number(d.removed ?? 0);
      const cmds = Number(d.commandsRun ?? 0);
      return `✓ Finished — ${files} file${files === 1 ? "" : "s"} changed · ${cmds} command${cmds === 1 ? "" : "s"}`;
    }
    case "data-machine": {
      const cmds = ((d.commands as unknown[]) ?? []).length;
      return cmds > 0 ? `✓ Ran ${cmds} command${cmds === 1 ? "" : "s"} on the project machine` : null;
    }
    case "data-ping":
      return null; // heartbeat only
    case "data-run-error":
      return `⚠ ${String((d as { message?: string }).message ?? "The run hit an error").slice(0, 160)}`;
    case "tool-input-available":
      return `→ ${formatTool(String(evt.toolName ?? "tool"), evt.input)}`;
    default:
      return null;
  }
}

function formatTool(name: string, input: unknown): string {
  const inp = (input ?? {}) as Record<string, unknown>;
  const path = typeof inp.path === "string" ? inp.path : null;
  switch (name) {
    case "build_website":
      return "Building the site…";
    case "apply_patch":
      return path ? `Editing ${path}…` : "Applying edits…";
    case "write_file":
      return path ? `Writing ${path}…` : "Writing files…";
    case "read_file":
    case "project_map":
      return "Reading project files…";
    case "search_code":
    case "find_references":
      return "Searching the codebase…";
    case "update_tasks":
      return "Updating the task list…";
    case "review_brief":
      return "Reviewing the brief…";
    case "tavily_search":
    case "web_search":
      return "Researching…";
    case "browse_page":
      return "Reading a web page…";
    case "manage_secret":
      return "Managing secrets…";
    case "manage_config":
      return "Managing configuration…";
    case "check_database":
      return "Checking the database…";
    case "run_security_scan":
      return "Running a security scan…";
    default:
      return `Running ${name}…`;
  }
}

type DrainOpts = {
  runId: string;
  body: unknown;
  cookie: string | null;
  authorization: string | null;
  origin: string;
  /** Live mirror of timeline lines into the SSE response (optional). */
  onLine?: (line: string) => void;
};

/**
 * Open the real agent stream server-to-server and drain it, writing progress
 * to agent_runs. Runs detached from the client's request: closing the tab
 * does not stop this.
 */
async function drainAgentStream(opts: DrainOpts): Promise<void> {
  const { runId, body, origin } = opts;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.cookie) headers["cookie"] = opts.cookie;
  if (opts.authorization) headers["authorization"] = opts.authorization;

  const timeline: string[] = ["▶ Agent started — working in background"];
  let currentStep = "Starting…";
  let lastFlush = 0;

  const pushLine = (line: string) => {
    const t = line.trim();
    if (!t || timeline[timeline.length - 1] === t) return;
    timeline.push(t);
    if (timeline.length > 120) timeline.splice(0, timeline.length - 120);
    currentStep = t;
    opts.onLine?.(t);
  };
  const flush = async (force = false) => {
    if (!force && Date.now() - lastFlush < 5000) return;
    lastFlush = Date.now();
    try {
      await updateAgentRun(runId, { current_step: currentStep, timeline: [...timeline] });
    } catch {
      /* progress writes must never kill a real build */
    }
  };

  await flush(true);

  let res: Response;
  try {
    res = await fetch(`${origin}/api/build-chat`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      // build-chat itself caps at 600s (AbortSignal.timeout(600_000)); a
      // 620s ceiling here means a wedged inner request can never freeze the
      // run record forever.
      signal: AbortSignal.timeout(620_000),
    });
  } catch (e) {
    throw new Error(`Could not reach the agent: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
  }
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    throw new Error(`Agent request failed (${res.status}): ${text.slice(0, 300)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        let evt: { type?: string; data?: unknown; toolName?: string; input?: unknown };
        try {
          evt = JSON.parse(payload);
        } catch {
          continue;
        }
        const mapped = mapStreamEvent(evt);
        if (mapped) pushLine(mapped);
        await flush();
      }
      // Heartbeat the run record even when the agent is silently thinking,
      // so the client (and stale-sweeper) know the drain is alive.
      await flush();
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* noop */
    }
  }

  // build-chat's onFinish persists the messages; give it a moment.
  await new Promise((r) => setTimeout(r, 2500));
  pushLine("✓ Run complete");
  await updateAgentRun(runId, {
    status: "completed",
    current_step: "Done",
    timeline: [...timeline],
    completed_at: new Date().toISOString(),
  });
}

const SSE_HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  "X-Accel-Buffering": "no",
} as Record<string, string>;

/**
 * SSE response whose first data: line is the run envelope ({ runId, resumed }).
 * When a drain promise is given, the stream stays open and the drain runs
 * INSIDE this request (the only execution context Lovable keeps alive);
 * its outcome is recorded on the run record either way.
 */
function sseRunResponse(
  envelope: Record<string, unknown>,
  runId: string | null,
  drain: Promise<void> | null,
): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        } catch {
          /* client already gone; the run record carries the state */
        }
      };
      send(envelope);
      if (drain && runId) {
        try {
          await drain;
        } catch (e) {
          console.error("[agent-background] drain failed", e);
          try {
            await updateAgentRun(runId, {
              status: "failed",
              error: String((e as Error)?.message ?? e).slice(0, 500),
              completed_at: new Date().toISOString(),
            });
          } catch {
            /* noop */
          }
          send({ error: "The run failed on the server." });
        }
      }
      try {
        controller.close();
      } catch {
        /* noop */
      }
    },
  });
  return new Response(stream, { headers: SSE_HEADERS });
}

export const Route = createFileRoute("/api/agent-background")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        sweepRateLimitBuckets();
        const verdict = checkRateLimit(request, { limit: 10, windowMs: 60_000, scope: "agent-background" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        // Every FAILURE below must answer JSON. An unhandled throw bubbles to
        // the framework's generic HTML 500 page ("This page didn't load"), and
        // the chat client surfaces the response body — raw markup as chat text.
        // (The success path answers SSE — the drain runs inside that request.)
        try {
          const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return new Response("Unauthorized", { status: 401 });

        const raw = await readJsonBody<unknown>(request);
        if (!raw.ok) return raw.response;
        const parsed = bgBodySchema.safeParse(raw.body);
        if (!parsed.success) return err("invalid_body", "The request body failed validation.", 422);
        const body = parsed.data;

        const { data: project } = await supabase
          .from("projects")
          .select("id")
          .eq("id", body.projectId)
          .eq("user_id", user.id)
          .maybeSingle();
        if (!project) return new Response("Project not found", { status: 404 });

        // Sweep dead runs, then enforce max 1 live run per project.
        try {
          await markStaleRunsFailed();
        } catch {
          /* non-fatal */
        }
        let active = null;
        try {
          active = await getActiveRun(body.projectId, user.id);
        } catch {
          /* non-fatal: a DB blip here must not fail the whole request */
        }
        if (active) {
          return sseRunResponse({ runId: active.id, resumed: true }, null, null);
        }

        const prompt = extractPromptText(body.messages as unknown[]);
        let run;
        try {
          run = await createAgentRun({
            projectId: body.projectId,
            userId: user.id,
            prompt,
            model: body.model,
          });
        } catch (e) {
          return err("run_create_failed", "Could not start the background run.", 500);
        }

        // The drain runs INSIDE this request: Lovable kills void-ed work
        // once the handler returns, so the SSE response below stays open for
        // the whole run (that is what keeps the server-side drain alive).
        // The client reads the envelope and starts polling; the run record
        // carries all progress, so the SSE body itself stays quiet.
          return sseRunResponse(
            { runId: run.id, resumed: false },
            run.id,
            drainAgentStream({
              runId: run.id,
              body,
              cookie: request.headers.get("cookie"),
              authorization: request.headers.get("authorization"),
              origin: getOrigin(request),
            }),
          );
        } catch (e) {
          console.error("[agent-background] POST failed:", e);
          return err("server_error", "Could not start the background run. Please try again.", 500);
        }
      },

      GET: async ({ request }) => {
        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return new Response("Unauthorized", { status: 401 });
        const url = new URL(request.url);
        const runId = url.searchParams.get("runId");
        const projectId = url.searchParams.get("projectId");
        if (runId) {
          const run = await getAgentRun(runId);
          if (!run || run.user_id !== user.id) return new Response("Not found", { status: 404 });
          return Response.json({ run });
        }
        if (projectId) {
          const onlyRunning = url.searchParams.get("status") === "running";
          const runs = await listProjectRuns(projectId, user.id, 10);
          return Response.json({ runs: onlyRunning ? runs.filter((r) => r.status === "running") : runs });
        }
        return err("invalid_request", "Provide runId or projectId.", 400);
      },

      PATCH: async ({ request }) => {
        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return new Response("Unauthorized", { status: 401 });
        const url = new URL(request.url);
        const runId = url.searchParams.get("runId");
        if (!runId) return err("invalid_request", "Missing runId.", 400);
        const run = await getAgentRun(runId);
        if (!run || run.user_id !== user.id) return new Response("Not found", { status: 404 });
        const raw = await readJsonBody<{ status?: string }>(request);
        if (!raw.ok) return raw.response;
        if (raw.body?.status === "stopped" && run.status === "running") {
          await updateAgentRun(runId, { status: "stopped", completed_at: new Date().toISOString() });
        }
        return Response.json({ ok: true });
      },
    },
  },
});
