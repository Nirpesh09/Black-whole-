/**
 * AgentStatusLine — the single live status row for a run.
 *
 * One place, one rhythm: a small dot grid, the real label of the step that is
 * actually executing, what it has done so far, and how long the run has been
 * going. It replaces the free-floating "Thinking…" chip so the agent never
 * shows two competing animations at once.
 *
 * Only real values reach it: `label` comes from the running tool call, `steps`
 * from streamed activity, and the elapsed clock starts when the run starts.
 * Reduced motion keeps the grid static.
 */

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { ActivityGrid } from "@/components/agent/ThinkingIndicator";

function elapsedLabel(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

export function AgentStatusLine({
  label,
  steps,
  startedAt,
  className,
}: {
  label: string;
  steps?: number;
  startedAt?: number;
  className?: string;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const seconds = startedAt ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0;

  return (
    <div
      className={cn("flex min-w-0 items-center gap-2 px-1", className)}
      role="status"
      aria-live="polite"
    >
      <ActivityGrid state="working" />
      <span className="bw-text-shimmer truncate text-[13px] font-medium">{label}</span>
      <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground/60">
        {typeof steps === "number" && steps > 0 ? `${steps} steps · ` : ""}
        {elapsedLabel(seconds)}
      </span>
    </div>
  );
}
