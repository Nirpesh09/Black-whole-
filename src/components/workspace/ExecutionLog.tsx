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

export function ExecutionLog({ events, busy }: { events: ExecutionEvent[]; busy: boolean }) {
  if (!events.length) return null;

  return (
    <details className="rounded-xl border border-border px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">
        Latest run activity <span className="text-muted-foreground">({events.length})</span>
      </summary>
      <ol
        aria-label="Execution events"
        className="mt-2 max-h-72 divide-y divide-border overflow-y-auto"
      >
        {events.map((event) => (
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
                {!!event.blockedBy?.length && (
                  <span className="block break-words text-xs text-muted-foreground">
                    Waiting for {event.blockedBy.join(", ")}
                  </span>
                )}
              </div>
            ) : (
              <code className="break-all">{event.tool}</code>
            )}
            <span className="text-xs text-muted-foreground">
              {event.status === "running" && !busy ? "No result recorded" : STATUS[event.status]}
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}
