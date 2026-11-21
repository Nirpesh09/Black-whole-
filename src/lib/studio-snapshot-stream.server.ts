import { agentRunsDb, getAgentRun, type AgentRun } from "@/lib/agent-runs.server";

// Subscribe server-side so the viewer only receives the fields needed by Studio.
// Each message is a full snapshot. Missing an intermediate message never requires
// replaying a command in order to reconstruct the current view.
export function studioSnapshotStream(initial: AgentRun, signal: AbortSignal) {
  const db = agentRunsDb();
  const encoder = new TextEncoder();
  let close = () => {};
  let cancelled = false;
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        let latest = -1;
        let closed = false;
        const channel = db.channel(`studio-run-${initial.id}-${crypto.randomUUID()}`);
        const timer = setTimeout(() => close(), 60_000);
        close = () => {
          if (closed) return;
          closed = true;
          clearTimeout(timer);
          signal.removeEventListener("abort", close);
          void db.removeChannel(channel).catch(() => {});
          if (!cancelled) controller.close();
        };
        const send = (run: AgentRun | null) => {
          if (closed) return;
          if (
            !run ||
            run.id !== initial.id ||
            run.user_id !== initial.user_id ||
            run.project_id !== initial.project_id
          )
            return close();
          const stamp = Date.parse(run.updated_at);
          if (
            !Number.isFinite(stamp) ||
            stamp < latest ||
            (stamp === latest && run.status === "running")
          )
            return;
          latest = stamp;
          const progress = Object.fromEntries(
            [
              "drainClaimedAt",
              "tasks",
              "publicOpening",
              "teamReviews",
              "agentPhase",
              "skillIds",
              "executionLog",
              "awaitingApproval",
              "finalMessageId",
            ].map((key) => [key, run.progress?.[key]]),
          );
          const snapshot = {
            id: run.id,
            updated_at: run.updated_at,
            current_step: run.current_step,
            status: run.status,
            timeline: run.timeline,
            progress,
            error: run.error,
            result_summary: run.result_summary,
          };
          controller.enqueue(encoder.encode(`id: ${stamp}\ndata: ${JSON.stringify(snapshot)}\n\n`));
          if (run.status !== "running") close();
        };
        if (signal.aborted) return close();
        signal.addEventListener("abort", close, { once: true });
        send(initial);
        if (closed) return;
        channel
          .on(
            "postgres_changes",
            {
              event: "UPDATE",
              schema: "public",
              table: "agent_runs",
              filter: `id=eq.${initial.id}`,
            },
            (payload) => send(payload.new as AgentRun),
          )
          .subscribe((state) => {
            if (state === "SUBSCRIBED") void getAgentRun(initial.id).then(send).catch(close);
            if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") close();
          });
      },
      cancel() {
        cancelled = true;
        close();
      },
    }),
    {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "private, no-store",
        "X-Accel-Buffering": "no",
      },
    },
  );
}
