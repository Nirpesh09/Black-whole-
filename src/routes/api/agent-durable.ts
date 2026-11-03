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
  runSliceLoop,
  isValidSweep,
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
  return process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.BW_SERVICE_ROLE_KEY ?? "";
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

        // ---- provider probe: which endpoint/model actually answers --------
        if (action === "probe") {
          const { geminiModel } = await import("@/lib/agent-ai.server");
          const { generateText } = await import("ai");
          const has = {
            GEMINI_API_KEY: !!process.env.GEMINI_API_KEY,
            GOOGLE_GENERATIVE_AI_API_KEY: !!process.env.GOOGLE_GENERATIVE_AI_API_KEY,
            LOVABLE_API_KEY: !!process.env.LOVABLE_API_KEY,
          };
          try {
            const out = await generateText({ model: geminiModel("flash"), prompt: "Reply with the single word ok." });
            return json({ ok: true, has, text: out.text.slice(0, 80) });
          } catch (e) {
            const err = e as { message?: string; statusCode?: number; cause?: { message?: string } };
            return json({
              ok: false,
              has,
              message: String(err?.message ?? e).slice(0, 400),
              statusCode: err?.statusCode ?? null,
              cause: String(err?.cause?.message ?? "").slice(0, 400),
            });
          }
        }

        const db = agentRunsDb();

        // ---- worker-only --------------------------------------------------
        if (action === "step" || action === "watchdog") {
          // Workers use the service token. The run's owner may also drive its
          // own run, which is what the UI and recovery use; ownership is
          // checked below and the run id is never trusted blind.
          const sweep = request.headers.get("x-durable-sweep") ?? "";
          const worker = isWorker(request) || (!!sweep && (await isValidSweep(sweep)));
          let ownerId: string | null = null;
          if (!worker) {
            const userClient = userClientFromRequest(request);
            const { data: auth } = await userClient.auth.getUser();
            if (!auth?.user) return json({ error: "unauthorized" }, 401);
            ownerId = auth.user.id;
          }

          if (action === "step") {
            if (!body.runId) return json({ error: "runId required" }, 422);
            if (ownerId) {
              const owned = await getRun(body.runId).catch(() => null);
              if (!owned || owned.user_id !== ownerId) return json({ error: "not found" }, 404);
            }
            const results = await runSliceLoop(body.runId, 35_000);
            return json({ ok: true, slices: results });
          }

          // Watchdog: queued runs, plus running runs whose lease expired.
          const nowIso = new Date().toISOString();
          let sweepQuery = db
            .from(DURABLE_TABLE)
            .select("id, status, lease_expires_at, heartbeat_at")
            .in("status", ["queued", "running", "verifying"]);
          if (ownerId) sweepQuery = sweepQuery.eq("user_id", ownerId);
          const { data, error } = await sweepQuery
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

          // Work the picked runs INSIDE this request. A fire-and-forget chain is
          // killed when the response is sent, which is exactly why earlier
          // sweeps reported "resumed" while the runs never moved.
          const worked: Array<Record<string, unknown>> = [];
          const budgetEnd = Date.now() + 100_000;
          for (const r of picked.slice(0, 2)) {
            const left = budgetEnd - Date.now();
            if (left < 15_000) break;
            const slices = await runSliceLoop(r.id, Math.min(left, 60_000));
            worked.push({ run_id: r.id, slices: slices.map((x) => x.action) });
          }
          return json({ ok: true, resumed: picked.map((r) => r.id), worked });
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
          const rawCriteria = body.acceptanceCriteria ?? (body as { acceptance_criteria?: unknown }).acceptance_criteria;
          const criteria = Array.isArray(rawCriteria) ? rawCriteria.map(String).filter(Boolean) : [];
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
              max_steps: Number(body.maxSteps ?? (body as { max_steps?: number }).max_steps ?? 12),
              max_tokens_budget: Number(body.maxTokens ?? (body as { max_tokens_budget?: number }).max_tokens_budget ?? 120000),
              deadline_at: deadline,
            })
            .select("*")
            .single();
          if (error) return json({ error: error.message }, 500);

          const run = data as DurableRun;
          await appendEvent(run.id, "status", { status: "queued", goal });
          // First slices run inside THIS request: the fire-and-forget chain is
          // killed when the handler returns on this host.
          const slices = await runSliceLoop(run.id, 30_000);
          const fresh = await getRun(run.id).catch(() => null);
          return json({ ok: true, run: fresh ?? run, slices });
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
