import { authFetch } from "./auth-fetch";

export type RunEvent = {
  seq: number;
  type: string;
  payload: Record<string, unknown>;
  created_at: string;
};

export async function readRunEvents(
  body: ReadableStream<Uint8Array>,
  onEvent: (row: RunEvent) => void,
  onStatus: (status: string) => void,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return false;
      pending += decoder.decode(value, { stream: true });
      const frames = pending.split(/\r?\n\r?\n/);
      pending = frames.pop() ?? "";
      for (const frame of frames) {
        const lines = frame.split(/\r?\n/);
        const event = lines
          .find((l) => l.startsWith("event:"))
          ?.slice(6)
          .trim();
        const data = lines
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5))
          .join("\n");
        if (!data) continue; // heartbeat
        const row = JSON.parse(data);
        if (event === "done") {
          if (typeof row.status === "string") onStatus(row.status);
          return true;
        }
        if (event === "status" && typeof row.status === "string") onStatus(row.status);
        if (!event && Number.isSafeInteger(row.seq)) onEvent(row);
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

// Native EventSource cannot attach this app's Authorization header. Reconnect
// after the server's four-minute stream limit using the last displayed event.
export async function watchRun(
  runId: string,
  cursor: number,
  signal: AbortSignal,
  onEvent: (row: RunEvent) => void,
  onStatus: (status: string) => void,
) {
  let failures = 0;
  while (!signal.aborted) {
    const params = new URLSearchParams({ runId, after: String(cursor) });
    const started = Date.now();
    try {
      const res = await authFetch(`/api/agent-durable-stream?${params}`, { signal });
      if (!res.ok || !res.body) {
        if (res.status >= 400 && res.status < 500) failures = 3;
        throw new Error("Could not open run updates.");
      }
      const done = await readRunEvents(
        res.body,
        (row) => {
          if (row.seq <= cursor || signal.aborted) return;
          cursor = row.seq;
          onEvent(row);
        },
        onStatus,
      );
      if (done || signal.aborted) return;
    } catch {
      if (signal.aborted) return;
    }
    if (Date.now() - started >= 60000) failures = 0;
    if (++failures > 3) throw new Error("Run updates paused. Reopen this run to retry.");
    await new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        signal.removeEventListener("abort", finish);
        resolve();
      };
      const timer = setTimeout(finish, 1000 * failures);
      signal.addEventListener("abort", finish, { once: true });
    });
  }
}
