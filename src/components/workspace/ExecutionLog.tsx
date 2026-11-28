import type { ExecutionEvent } from "@/lib/execution-log";

const STATUS: Record<ExecutionEvent["status"], string> = {
  running: "Started",
  pending: "Pending",
  done: "Done",
  skipped: "Skipped",
  returned: "Returned",
  failed: "Failed",
  denied: "Denied",
};

function ToolDetails({
  event,
  busy,
}: {
  event: Extract<ExecutionEvent, { tool: string }>;
  busy: boolean;
}) {
  const duration =
    event.endedAt === undefined ? null : Math.max(0, event.endedAt - event.startedAt);
  return (
    <details
      className="bw-tool-detail"
      data-status={event.status === "running" && !busy ? "unknown" : event.status}
    >
      <summary>
        {event.tool.replaceAll("_", " ")} {event.path} ·{" "}
        {event.status === "running" && !busy ? "No result recorded" : STATUS[event.status]}
      </summary>
      <p>
        Tool call <code>{event.id}</code>
        {duration !== null && <> · {(duration / 1000).toFixed(1)} s</>}
      </p>
    </details>
  );
}

export function ExecutionLog({ events, busy }: { events: ExecutionEvent[]; busy: boolean }) {
  if (!events.length) return null;

  const taskIds = new Set(events.filter((event) => event.kind === "task").map((event) => event.id));
  const roots = events.filter((event) => event.kind || !event.taskId || !taskIds.has(event.taskId));
  return (
    <details className="rounded-xl border border-border px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">
        Latest run activity <span className="text-muted-foreground">({events.length})</span>
      </summary>
      <ol
        aria-label="Execution events"
        className="mt-2 max-h-72 divide-y divide-border overflow-y-auto"
      >
        {roots.map((event) => (
          <li
            key={`${event.kind ?? "tool"}:${event.id}`}
            className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2 text-sm"
          >
            {event.kind ? (
              <div className="min-w-0">
                <span className="break-words">{event.title}</span>
                <span className="block text-xs text-muted-foreground">
                  {event.kind === "task" ? "Lead agent" : "Specialist review"}
                </span>
                {event.kind === "task" && (
                  <ul aria-label={event.title}>
                    {events.map(
                      (child) =>
                        !child.kind &&
                        child.taskId === event.id && (
                          <li key={child.id} className="mt-1 break-words border-l pl-2 text-xs">
                            <ToolDetails event={child} busy={busy} />
                          </li>
                        ),
                    )}
                  </ul>
                )}
                {!!event.blockedBy?.length && (
                  <span className="block break-words text-xs text-muted-foreground">
                    Waiting for {event.blockedBy.join(", ")}
                  </span>
                )}
              </div>
            ) : (
              <ToolDetails event={event} busy={busy} />
            )}
            {event.kind && (
              <span className="text-xs text-muted-foreground">
                {event.status === "running" && !busy ? "No result recorded" : STATUS[event.status]}
              </span>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}
