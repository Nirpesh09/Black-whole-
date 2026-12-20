// SSE view of a durable run's append-only event log.
// Replays from ?after=<seq> (or Last-Event-ID), then streams new events and a
// heartbeat comment every 15s. The client reconnects with an authenticated fetch.
import { createFileRoute } from "@tanstack/react-router";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { agentRunsDb } from "@/lib/agent-runs.server";
import { getRun } from "@/lib/durable-agent.server";

const HEARTBEAT_MS = 15_000;
const MAX_STREAM_MS = 240_000;
const POLL_MS = 1_500;

export const Route = createFileRoute("/api/agent-durable-stream")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const runId = url.searchParams.get("runId");
        if (!runId) return new Response("runId required", { status: 422 });

        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return new Response("unauthorized", { status: 401 });

        // Long-lived SSE stream: per-account budget (10 new streams/min)
        // so one account cannot hold many concurrent streams open.
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, {
          limit: 10,
          windowMs: 60_000,
          scope: "agent-durable-stream",
          identity: user.id,
        });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const run = await getRun(runId);
        if (!run || run.user_id !== user.id) return new Response("not found", { status: 404 });

        const lastId = Number(request.headers.get("last-event-id") ?? url.searchParams.get("after") ?? 0);
        let cursor = Number.isFinite(lastId) ? lastId : 0;
        const db = agentRunsDb();
        const enc = new TextEncoder();
        const started = Date.now();

        let closed = false;
        let cancelStream = () => { closed = true; };
        const stream = new ReadableStream({
          cancel() { cancelStream(); },
          async start(controller) {
            const send = (chunk: string) => {
              if (closed) return;
              try {
                controller.enqueue(enc.encode(chunk));
              } catch {
                closed = true;
              }
            };

            const heartbeat = setInterval(() => send(`: heartbeat ${Date.now()}\n\n`), HEARTBEAT_MS);

            const stop = () => {
              closed = true;
              clearInterval(heartbeat);
              request.signal.removeEventListener("abort", stop);
              try {
                controller.close();
              } catch {
                /* already closed */
              }
            };

            cancelStream = stop;
            if (request.signal.aborted) return stop();
            request.signal.addEventListener("abort", stop, { once: true });
            try {
              while (!closed) {
                const { data: rows, error } = await db
                  .from("agent_events")
                  .select("seq, type, payload, created_at")
                  .eq("run_id", runId)
                  .gt("seq", cursor)
                  .order("seq", { ascending: true })
                  .limit(200);

                if (closed || error) return;
                for (const row of rows ?? []) {
                  const ev = row as { seq: number; type: string; payload: unknown };
                  cursor = Math.max(cursor, ev.seq);
                  send(`id: ${ev.seq}\ndata: ${JSON.stringify(row)}\n\n`);
                }

                // Drain a full page before checking final status. A completed
                // run can have more than one page of outstanding events.
                if (rows?.length === 200) continue;
                const fresh = await getRun(runId);
                const terminal = !fresh || ["completed", "failed", "cancelled", "paused_budget"].includes(fresh.status);
                if (rows && rows.length) send(`event: status\ndata: ${JSON.stringify({ status: fresh?.status })}\n\n`);
                if (terminal) {
                  send(`event: done\ndata: ${JSON.stringify({ status: fresh?.status })}\n\n`);
                  stop();
                  return;
                }
                if (Date.now() - started > MAX_STREAM_MS) {
                  // The client reconnects with the last received sequence.
                  stop();
                  return;
                }
                await new Promise((r) => setTimeout(r, POLL_MS));
              }
            } catch {
              // The client reconnects from its last received sequence.
            } finally {
              stop();
            }
          },
        });

        return new Response(stream, {
          headers: {
            "content-type": "text/event-stream",
            "cache-control": "no-cache, no-transform",
            connection: "keep-alive",
          },
        });
      },
    },
  },
});
