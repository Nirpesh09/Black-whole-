import { z } from "zod";
import { agentRunsDb } from "@/lib/agent-runs.server";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { refundSuperagentCredits } from "@/lib/credits.server";
import { err } from "@/lib/api";
import type { BackgroundJob } from "@/lib/background-agent-jobs.server";

const liveStates = ["queued", "running"];
const finished = (job: Pick<BackgroundJob, "status">) =>
  !liveStates.includes(job.status);
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export function watchSuperagentJob(id: string, signal: AbortSignal): Response {
  const encoder = new TextEncoder();
  let closed = false;
  return new Response(
    new ReadableStream<Uint8Array>({
      async start(controller) {
        let seq = -1;
        try {
          while (!closed && !signal.aborted) {
            const { data: job, error: jobError } = await agentRunsDb()
              .from("background_agent_jobs")
              .select("status, issue")
              .eq("id", id)
              .single();
            if (jobError) throw jobError;
            const { data: events, error: eventError } = await agentRunsDb()
              .from("background_agent_events")
              .select("seq, chunk")
              .eq("job_id", id)
              .gt("seq", seq)
              .order("seq")
              .limit(40);
            if (eventError) throw eventError;
            if (closed || signal.aborted) break;
            for (const event of events) {
              controller.enqueue(encoder.encode(event.chunk));
              seq = event.seq;
            }
            if (events.length === 40) continue;
            if (finished(job)) {
              if (job.issue) {
                const part = { type: "error", errorText: job.issue };
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify(part)}\n\n`),
                );
              }
              controller.enqueue(encoder.encode("data: [DONE]\n\n"));
              break;
            }
            if (!events.length)
              controller.enqueue(encoder.encode(": waiting\n\n"));
            await wait(1000);
          }
          if (!closed) controller.close();
        } catch {
          if (!closed)
            controller.error(
              new Error(
                "The connection to this run was interrupted. Reopen the conversation to reconnect.",
              ),
            );
        }
      },
      cancel() {
        closed = true;
      },
    }),
    {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
        "x-vercel-ai-ui-message-stream": "v1",
        "x-agent-job-id": id,
      },
    },
  );
}

export async function getSuperagentJob(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const thread = z.string().uuid().safeParse(params.get("threadId"));
  if (!thread.success) return new Response(null, { status: 204 });
  const {
    data: { user },
  } = await userClientFromRequest(request).auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { data: job, error } = await agentRunsDb()
    .from("background_agent_jobs")
    .select("id, status")
    .eq("user_id", user.id)
    .eq("thread_id", thread.data)
    .eq("kind", "superagent")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error)
    return err("watch_unavailable", "Could not reconnect to the run.", 503);
  if (!job || job.id === params.get("seen") || job.status === "stopped") {
    return new Response(null, { status: 204 });
  }
  return watchSuperagentJob(job.id, request.signal);
}

export async function stopSuperagentJob(request: Request): Promise<Response> {
  const id = z
    .string()
    .uuid()
    .safeParse(new URL(request.url).searchParams.get("jobId"));
  if (!id.success) return err("invalid_run", "Missing run id.", 422);
  const {
    data: { user },
  } = await userClientFromRequest(request).auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { data, error } = await agentRunsDb()
    .from("background_agent_jobs")
    .update({
      status: "stopped",
      heartbeat_at: new Date().toISOString(),
      request_body: {},
    })
    .eq("id", id.data)
    .eq("kind", "superagent")
    .eq("user_id", user.id)
    .in("status", liveStates)
    .select("id")
    .maybeSingle();
  if (error) return err("stop_failed", "Could not stop this run.", 503);
  if (data) await refundSuperagentCredits(user.id, id.data);
  return new Response(null, { status: 204 });
}

export async function runSuperagentJob(
  job: BackgroundJob,
  signal: AbortSignal,
  execute: (signal: AbortSignal, reportFailed: () => void) => Promise<Response>,
): Promise<Response> {
  const db = agentRunsDb();
  const { data: claim, error } = await db
    .from("background_agent_jobs")
    .update({ status: "running", heartbeat_at: new Date().toISOString() })
    .eq("id", job.id)
    .eq("status", "queued")
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!claim) return new Response(null, { status: 204 });

  const stop = new AbortController();
  const workSignal = AbortSignal.any([
    signal,
    stop.signal,
    AbortSignal.timeout(13 * 60_000),
  ]);
  let pending = "";
  let seq = 0;
  let inFlight: Promise<void> | undefined;
  let storageFailure: unknown;
  let issue: string | null = null;
  let inferenceFailed = false;

  async function flush() {
    const { data: live, error: statusError } = await db
      .from("background_agent_jobs")
      .update({ heartbeat_at: new Date().toISOString() })
      .eq("id", job.id)
      .eq("status", "running")
      .select("id")
      .maybeSingle();
    if (statusError) throw statusError;
    if (!live) {
      stop.abort();
      return;
    }
    if (!pending) return;
    const chunk = pending;
    pending = "";
    const { error: eventError } = await db
      .from("background_agent_events")
      .insert({ job_id: job.id, seq: seq++, chunk });
    if (eventError) throw eventError;
  }

  const timer = setInterval(() => {
    if (inFlight || workSignal.aborted) return;
    inFlight = flush()
      .catch((failure: unknown) => {
        storageFailure = failure;
        stop.abort();
      })
      .finally(() => {
        inFlight = undefined;
      });
  }, 1000);

  try {
    const response = await execute(workSignal, () => {
      inferenceFailed = true;
    });
    if (!response.ok || !response.body) {
      const raw = (await response.text()).trim();
      issue =
        raw && !raw.startsWith("<")
          ? raw.slice(0, 500)
          : "SuperAgent could not start this task.";
    } else {
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      const cancel = () => {
        void reader.cancel().catch(() => null);
      };
      workSignal.addEventListener("abort", cancel, { once: true });
      if (workSignal.aborted) cancel();
      let remainder = "";
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          remainder += value;
          let end = remainder.indexOf("\n\n");
          while (end !== -1) {
            const event = remainder.slice(0, end);
            remainder = remainder.slice(end + 2);
            if (event !== "data: [DONE]") pending += `${event}\n\n`;
            end = remainder.indexOf("\n\n");
          }
        }
      } finally {
        workSignal.removeEventListener("abort", cancel);
        reader.releaseLock();
      }
      if (workSignal.aborted) throw storageFailure ?? workSignal.reason;
    }
  } catch (failure) {
    console.error("[superagent] background worker interrupted", {
      jobId: job.id,
      failure,
    });
    issue =
      "The server interrupted this run. Review the saved progress before trying again.";
  } finally {
    clearInterval(timer);
  }

  await inFlight;
  await flush();
  const { error: finishError } = await db
    .from("background_agent_jobs")
    .update({
      status: issue || inferenceFailed ? "failed" : "completed",
      issue,
      heartbeat_at: new Date().toISOString(),
      request_body: {},
    })
    .eq("id", job.id)
    .eq("status", "running");
  if (finishError) throw finishError;
  if (issue || inferenceFailed)
    await refundSuperagentCredits(job.user_id, job.id);
  return new Response(null, { status: 204 });
}
