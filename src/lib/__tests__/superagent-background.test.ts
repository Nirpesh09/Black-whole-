// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  runSuperagentJob,
  watchSuperagentJob,
} from "@/lib/superagent-background.server";
import type { BackgroundJob } from "@/lib/background-agent-jobs.server";

const storage = vi.hoisted(() => {
  const job: BackgroundJob = {
    id: "test-run",
    kind: "superagent",
    user_id: "owner",
    thread_id: "conversation",
    request_body: {},
    worker_origin: "https://example.test",
    status: "queued",
    issue: null,
    created_at: "",
  };
  const events: Array<{ seq: number; chunk: string }> = [];
  return { job, events };
});

vi.mock("@/lib/agent-runs.server", () => ({
  agentRunsDb: () => ({
    from: (table: string) => {
      const conditions: Record<string, unknown> = {};
      let patch: Partial<BackgroundJob> = {};
      let after = -1;
      const update = () => {
        if (conditions.status && conditions.status !== storage.job.status)
          return null;
        Object.assign(storage.job, patch);
        return { ...storage.job };
      };
      const query = {
        select: () => query,
        eq: (key: string, value: unknown) => {
          conditions[key] = value;
          return query;
        },
        update: (value: Partial<BackgroundJob>) => {
          patch = value;
          return query;
        },
        gt: (_key: string, value: number) => {
          after = value;
          return query;
        },
        order: () => query,
        insert: async (event: { seq: number; chunk: string }) => {
          storage.events.push(event);
          return { error: null };
        },
        limit: async () => ({
          data: storage.events.filter((event) => event.seq > after),
          error: null,
        }),
        single: async () => ({ data: { ...storage.job }, error: null }),
        maybeSingle: async () => ({ data: update(), error: null }),
        then: (resolve: (value: { error: null }) => void) => {
          if (table === "background_agent_jobs") update();
          resolve({ error: null });
        },
      };
      return query;
    },
  }),
}));
vi.mock("@/lib/agent-auth.server", () => ({ userClientFromRequest: vi.fn() }));
vi.mock("@/lib/credits.server", () => ({ refundSuperagentCredits: vi.fn() }));

describe("SuperAgent background runs", () => {
  it("finishes after the viewer disconnects and replays the saved reply to a new viewer", async () => {
    const worker = new AbortController();
    const browser = new AbortController();
    const encoder = new TextEncoder();
    let output!: ReadableStreamDefaultController<Uint8Array>;
    const execute = vi.fn(
      async () =>
        new Response(
          new ReadableStream({
            start: (controller) => {
              output = controller;
            },
          }),
        ),
    );
    const work = runSuperagentJob(storage.job, worker.signal, execute);

    const firstViewer = watchSuperagentJob(
      storage.job.id,
      browser.signal,
    ).body!.getReader();
    await firstViewer.read();
    browser.abort();
    await firstViewer.cancel();

    expect(
      (await runSuperagentJob(storage.job, worker.signal, execute)).status,
    ).toBe(204);
    expect(execute).toHaveBeenCalledTimes(1);
    output.enqueue(
      encoder.encode(
        'data: {"type":"text-delta","id":"1","delta":"Finished"}\n',
      ),
    );
    output.enqueue(encoder.encode("\ndata: [DONE]\n\n"));
    output.close();
    await work;

    expect(storage.job.status).toBe("completed");
    expect(worker.signal.aborted).toBe(false);
    const replay = await watchSuperagentJob(
      storage.job.id,
      new AbortController().signal,
    ).text();
    expect(replay).toContain('"delta":"Finished"');
    expect(replay.match(/\[DONE\]/g)).toHaveLength(1);
  });
});
