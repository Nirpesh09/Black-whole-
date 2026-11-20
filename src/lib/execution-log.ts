const MAX_EVENTS = 60;
const TOOL_NAME = /^[a-z][a-z0-9_]{0,63}$/i;
const CALL_ID = /^[a-z0-9_.:-]{1,120}$/i;

export type ExecutionEvent = {
  id: string;
  tool: string;
  status: "running" | "returned" | "failed" | "denied";
  startedAt: number;
  endedAt?: number;
};

export type ExecutionStreamPart = {
  type?: string;
  toolCallId?: string;
  toolName?: string;
  output?: unknown;
};

export function recordExecutionEvent(
  events: ExecutionEvent[],
  part: ExecutionStreamPart,
  now: number,
): ExecutionEvent[] {
  const { type, toolCallId: id, toolName: tool, output } = part;
  if (typeof id !== "string" || !CALL_ID.test(id)) return events;
  const index = events.findIndex((event) => event.id === id);

  if (type === "tool-input-available") {
    if (index !== -1 || typeof tool !== "string" || !TOOL_NAME.test(tool)) return events;
    return [...events, { id, tool, status: "running" as const, startedAt: now }].slice(-MAX_EVENTS);
  }

  const event = events[index];
  if (!event || event.status !== "running") return events;
  let status: ExecutionEvent["status"];
  if (type === "tool-output-denied") status = "denied";
  else if (type === "tool-output-error") status = "failed";
  else if (type === "tool-output-available") {
    const result = output as { ok?: unknown; success?: unknown } | null;
    status = result?.ok === false || result?.success === false ? "failed" : "returned";
  } else {
    return events;
  }

  return events.map((item, i) => (i === index ? { ...item, status, endedAt: now } : item));
}

export function readExecutionLog(value: unknown): ExecutionEvent[] {
  if (!Array.isArray(value)) return [];
  const events = new Map<string, ExecutionEvent>();
  for (const item of value.slice(-MAX_EVENTS)) {
    if (!item || typeof item !== "object") continue;
    const { id, tool, status, startedAt, endedAt } = item;
    if (
      typeof id !== "string" ||
      !CALL_ID.test(id) ||
      typeof tool !== "string" ||
      !TOOL_NAME.test(tool) ||
      (status !== "running" &&
        status !== "returned" &&
        status !== "failed" &&
        status !== "denied") ||
      typeof startedAt !== "number" ||
      !Number.isFinite(startedAt)
    )
      continue;
    events.set(id, {
      id,
      tool,
      status,
      startedAt,
      endedAt: typeof endedAt === "number" && Number.isFinite(endedAt) ? endedAt : undefined,
    });
  }
  return [...events.values()];
}
