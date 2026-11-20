import { TEAM_SPECIALISTS } from "./normal-agent-team.ts";

const MAX_EVENTS = 60;
const TOOL_NAME = /^[a-z][a-z0-9_]{0,63}$/i;
const CALL_ID = /^[a-z0-9_.:-]{1,120}$/i;

type ToolEvent = {
  kind?: undefined;
  id: string;
  tool: string;
  status: "running" | "returned" | "failed" | "denied";
  startedAt: number;
  endedAt?: number;
};

const TASK_STATUSES = ["pending", "running", "done", "failed", "skipped"] as const;
type AssignmentEvent = {
  kind: "task" | "specialist";
  id: string;
  title: string;
  status: (typeof TASK_STATUSES)[number];
  startedAt: number;
  endedAt?: number;
};

export type ExecutionEvent = ToolEvent | AssignmentEvent;

export type ExecutionStreamPart = {
  type?: string;
  toolCallId?: string;
  toolName?: string;
  output?: unknown;
  data?: unknown;
};

export function recordExecutionEvent(
  events: ExecutionEvent[],
  part: ExecutionStreamPart,
  now: number,
): ExecutionEvent[] {
  if (part.type === "data-tasks" || part.type === "data-team-review") {
    return recordAssignments(events, part, now);
  }
  const { type, toolCallId: id, toolName: tool, output } = part;
  if (typeof id !== "string" || !CALL_ID.test(id)) return events;
  const index = events.findIndex((event) => !event.kind && event.id === id);

  if (type === "tool-input-available") {
    if (index !== -1 || typeof tool !== "string" || !TOOL_NAME.test(tool)) return events;
    return [...events, { id, tool, status: "running" as const, startedAt: now }].slice(-MAX_EVENTS);
  }

  const event = events[index];
  if (!event || event.kind || event.status !== "running") return events;
  let status: ToolEvent["status"];
  if (type === "tool-output-denied") status = "denied";
  else if (type === "tool-output-error") status = "failed";
  else if (type === "tool-output-available") {
    const result = output as { ok?: unknown; success?: unknown } | null;
    status = result?.ok === false || result?.success === false ? "failed" : "returned";
  } else {
    return events;
  }

  return events.map((item) => (item === event ? { ...event, status, endedAt: now } : item));
}

function isTaskStatus(value: unknown): value is AssignmentEvent["status"] {
  return TASK_STATUSES.some((status) => status === value);
}

function recordAssignments(events: ExecutionEvent[], part: ExecutionStreamPart, now: number) {
  const data = part.data as Record<string, unknown> | null;
  const updates: Omit<AssignmentEvent, "startedAt">[] = [];
  if (part.type === "data-tasks" && Array.isArray(data?.tasks)) {
    const occurrences = new Map<string, number>();
    for (const task of data.tasks.slice(0, 20)) {
      if (typeof task?.title !== "string" || !task.title.trim() || !isTaskStatus(task.status))
        continue;
      const title = task.title.trim().slice(0, 140);
      const occurrence = (occurrences.get(title) ?? 0) + 1;
      occurrences.set(title, occurrence);
      updates.push({ kind: "task", id: `${occurrence}:${title}`, title, status: task.status });
    }
  }
  if (part.type === "data-team-review") {
    const specialist = TEAM_SPECIALISTS.find(({ id }) => id === data?.id);
    const status = data?.status === "error" ? "failed" : data?.status;
    if (specialist && (status === "running" || status === "done" || status === "failed")) {
      updates.push({ kind: "specialist", id: specialist.id, title: specialist.label, status });
    }
  }

  const next = [...events];
  for (const update of updates) {
    const index = next.findIndex((event) => event.kind === update.kind && event.id === update.id);
    const previous = next[index];
    if (previous?.status === update.status) continue;
    const open = update.status === "pending" || update.status === "running";
    const row = {
      ...update,
      startedAt: previous?.startedAt ?? now,
      endedAt: open ? undefined : now,
    };
    if (index < 0) next.push(row);
    else next[index] = row;
  }
  return next.slice(-MAX_EVENTS);
}

export function readExecutionLog(value: unknown): ExecutionEvent[] {
  if (!Array.isArray(value)) return [];
  const events = new Map<string, ExecutionEvent>();
  for (const item of value.slice(-MAX_EVENTS)) {
    if (!item || typeof item !== "object") continue;
    const { kind, id, tool, title, status, startedAt, endedAt } = item;
    const end = typeof endedAt === "number" && Number.isFinite(endedAt) ? endedAt : undefined;
    if (kind === "task" || kind === "specialist") {
      if (
        typeof id !== "string" ||
        id.length > 144 ||
        typeof title !== "string" ||
        title.length > 140 ||
        !isTaskStatus(status) ||
        typeof startedAt !== "number" ||
        !Number.isFinite(startedAt)
      )
        continue;
      events.set(`${kind}:${id}`, { kind, id, title, status, startedAt, endedAt: end });
      continue;
    }
    if (kind !== undefined) continue;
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
    events.set(`tool:${id}`, {
      id,
      tool,
      status,
      startedAt,
      endedAt: typeof endedAt === "number" && Number.isFinite(endedAt) ? endedAt : undefined,
    });
  }
  return [...events.values()];
}
