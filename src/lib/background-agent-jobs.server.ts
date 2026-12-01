import { z } from "zod";
import { agentRunsDb } from "@/lib/agent-runs.server";
import { readJsonBody } from "@/lib/api";

export type BackgroundJob = {
  id: string;
  kind: "build" | "superagent";
  user_id: string;
  thread_id: string | null;
  request_body: Record<string, unknown>;
  worker_origin: string;
  status: "queued" | "running" | "completed" | "failed" | "stopped";
  issue: string | null;
  created_at: string;
};

export function workerOrigin(): string {
  const origin = new URL(
    process.env.AGENT_WORKER_ORIGIN || "https://app.blackwhole.online",
  );
  if (origin.protocol !== "https:" || origin.username || origin.password) {
    throw new Error("Invalid agent worker origin");
  }
  return origin.origin;
}

export async function enqueueAgentJob(
  id: string,
  kind: BackgroundJob["kind"],
  userId: string,
  body: Record<string, unknown>,
  threadId: string | null = null,
) {
  return agentRunsDb().rpc("enqueue_background_agent_job", {
    p_id: id,
    p_kind: kind,
    p_user_id: userId,
    p_thread_id: threadId,
    p_body: body,
    p_origin: workerOrigin(),
  });
}

export async function readWorkerJob(
  request: Request,
  kind: BackgroundJob["kind"],
) {
  const token = z
    .string()
    .uuid()
    .safeParse(request.headers.get("x-agent-job-token"));
  if (!token.success) return null;
  const raw = await readJsonBody<{ jobId?: string }>(request, 1024);
  if (!raw.ok) return null;
  const id = z.string().uuid().safeParse(raw.body?.jobId);
  if (!id.success) return null;
  const { data, error } = await agentRunsDb()
    .from("background_agent_jobs")
    .select(
      "id, kind, user_id, thread_id, request_body, worker_origin, status, issue, created_at",
    )
    .eq("id", id.data)
    .eq("worker_token", token.data)
    .eq("kind", kind)
    .maybeSingle();
  if (error) throw error;
  return data as BackgroundJob | null;
}

/** Keep the server-to-server HTTP request active through hosting proxy idle limits. */
export function holdAgentWorker(work: () => Promise<Response>): Response {
  const encoder = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (line: string) => {
        if (!closed) controller.enqueue(encoder.encode(line));
      };
      write(": worker connected\n\n");
      const timer = setInterval(() => write(": worker active\n\n"), 10_000);
      try {
        const result = await work();
        write(
          `data: ${JSON.stringify({ ok: result.ok, status: result.status })}\n\n`,
        );
      } catch (error) {
        console.error("[background-agent] worker error", error);
        write('data: {"ok":false}\n\n');
      } finally {
        clearInterval(timer);
        if (!closed) controller.close();
      }
    },
    cancel() {
      closed = true;
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
