// Durable agent API: create / list / read / cancel / resume / step / watchdog.
//
// The step and watchdog actions are worker-only (the service-role token in
// x-durable-worker, which never leaves the server). Everything else is the
// signed-in owner acting on their own runs.
import { createFileRoute } from "@tanstack/react-router";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { agentRunsDb } from "@/lib/agent-runs.server";
import {
  DURABLE_TABLE,
  appendEvent,
  chainNext,
  getRun,
  runSlice,
  type DurableRun,
} from "@/lib/durable-agent.server";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function workerToken(): string {
  return process.env.BW_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
}

function isWorker(request: Request): boolean {
  const got = request.headers.get("x-durable-worker") ?? "";
  const want = workerToken();
  return !!want && got === want;
}

type Body = {
  action?: string;
  runId?: string;
  goal?: string;
  acceptanceCriteria?: string[];
  maxSteps?: number;
  maxTokens?: number;
  deadlineMinutes?: number;
  projectId?: string | null;
  limit?: number;
  afterSeq?: number;
};

export const Route = createFileRoute("/api/agent-durable")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: Body;
        try {
          body = (await request.json()) as Body;
        } catch {
          return json({ error: "invalid json" }, 400);
        }
        const action = String(body.action ?? "");
        const db = agentRunsDb();

        // ---- worker-only --------------------------------------------------
        if (action === "step" || action === "watchdog") {
          if (!isWorker(request)) return json({ error: "unauthorized" }, 401);

          if (action === "step") {
            if (!body.runId) return json({ error: "runId required" }, 422);
            const result = await runSlice(body.runId);
            return json(result);
          }

          // Watchdog: queued runs, plus running runs whose lease expired.
          const nowIso = new Date().toISOString();
          const { data, error } = await db
            .from(DURABLE_TABLE)
            .select("id, status, lease_expires_at, heartbeat_at")
            .in("status", ["queued", "running", "verifying"])
            .order("created_at", { ascending: true })
            .limit(25);
          if (error) return json({ error: error.message }, 500);

          const picked = (data ?? []).filter((r) => {
            const row = r as { status: string; lease_expires_at: string; heartbeat_at: string };
            if (row.status === "queued") return true;
            const leaseStale = new Date(row.lease_expires_at).getTime() < Date.now();
            const beatStale = Date.now() - new Date(row.heartbeat_at).getTime() > 180_000;
            return leaseStale && beatStale;
          }) as Array<{ id: string }>;

          for (const r of picked) void chainNext(r.id);
          return json({ ok: true, resumed: picked.map((r) => r.id) });
        }

        // ---- owner --------------------------------------------------------
        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return json({ error: "unauthorized" }, 401);

        if (action === "create") {
          const goal = String(body.goal ?? "").trim();
          if (!goal) return json({ error: "goal required" }, 422);
          const criteria = Array.isArray(body.acceptanceCriteria)
            ? body.acceptanceCriteria.map(String).filter(Boolean)
            : [];
          const deadline =
            typeof body.deadlineMinutes === "number" && body.deadlineMinutes > 0
              ? new Date(Date.now() + body.deadlineMinutes * 60_000).toISOString()
              : null;

          const { data, error } = await db
            .from(DURABLE_TABLE)
            .insert({
              user_id: user.id,
              project_id: body.projectId ?? null,
              goal,
              acceptance_criteria: criteria,
              status: "queued",
              max_steps: body.maxSteps ?? 12,
              max_tokens_budget: body.maxTokens ?? 120000,
              deadline_at: deadline,
            })
            .select("*")
            .single();
          if (error) return json({ error: error.message }, 500);

          const run = data as DurableRun;
          await appendEvent(run.id, "status", { status: "queued", goal });
          void chainNext(run.id);
          return json({ ok: true, run });
        }

        if (action === "list") {
          const { data, error } = await db
            .from(DURABLE_TABLE)
            .select("*")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(Math.min(body.limit ?? 25, 100));
          if (error) return json({ error: error.message }, 500);
          return json({ ok: true, runs: data ?? [] });
        }

        if (!body.runId) return json({ error: "runId required" }, 422);
        const run = await getRun(body.runId);
        if (!run || run.user_id !== user.id) return json({ error: "not found" }, 404);

        if (action === "get") {
          const { data: events } = await db
            .from("agent_events")
            .select("seq, type, payload, created_at")
            .eq("run_id", run.id)
            .gt("seq", body.afterSeq ?? 0)
            .order("seq", { ascending: true })
            .limit(500);
          const { data: files } = await db
            .from("agent_files")
            .select("path, version, updated_at")
            .eq("run_id", run.id)
            .order("path");
          return json({ ok: true, run, events: events ?? [], files: files ?? [] });
        }

        if (action === "cancel") {
          await db
            .from(DURABLE_TABLE)
            .update({ cancel_requested: true })
            .eq("id", run.id);
          await appendEvent(run.id, "status", { status: "cancel_requested" });
          void chainNext(run.id);
          return json({ ok: true, runId: run.id, cancelRequested: true });
        }

        if (action === "resume") {
          const patch: Record<string, unknown> = {
            status: "running",
            cancel_requested: false,
            lease_expires_at: new Date(0).toISOString(),
          };
          if (run.status === "paused_budget") {
            patch.max_steps = Math.max(run.max_steps, run.step_count + 8);
            patch.max_tokens_budget = Math.max(
              run.max_tokens_budget,
              run.tokens_used + Math.floor((run.max_tokens_budget || 120000) / 2),
            );
          }
          if (run.status === "failed") patch.verify_attempts = 0;
          await db.from(DURABLE_TABLE).update(patch).eq("id", run.id);
          await appendEvent(run.id, "status", { status: "running", reason: "resumed by owner" });
          void chainNext(run.id);
          return json({ ok: true, runId: run.id, resumed: true });
        }

        return json({ error: `unknown action: ${action}` }, 400);
      },

      GET: async ({ request }) => {
        const url = new URL(request.url);
        const runId = url.searchParams.get("runId");
        if (!runId) return json({ error: "runId required" }, 422);

        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return json({ error: "unauthorized" }, 401);

        const run = await getRun(runId);
        if (!run || run.user_id !== user.id) return json({ error: "not found" }, 404);

        const db = agentRunsDb();
        const after = Number(url.searchParams.get("afterSeq") ?? 0);
        const { data: events } = await db
          .from("agent_events")
          .select("seq, type, payload, created_at")
          .eq("run_id", runId)
          .gt("seq", after)
          .order("seq", { ascending: true })
          .limit(500);
        return json({ ok: true, run, events: events ?? [] });
      },
    },
  },
});
