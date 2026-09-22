import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AgentPlan } from "@/components/agent/PlanCard";
import type { ActivityStep } from "@/components/agent/activity";

export type PlanTaskState = "pending" | "running" | "done";

/**
 * Real progress only: a task counts as running/done when a step the server
 * actually streamed mentions one of the task's distinctive words. Tasks with
 * no matching streamed step stay "pending" — nothing here is simulated.
 */
function taskStates(tasks: string[], steps: ActivityStep[]): PlanTaskState[] {
  const haystack = steps.map((s) => ({
    text: `${s.label} ${s.detail ?? ""} ${s.path ?? ""}`.toLowerCase(),
    status: s.status,
  }));
  return tasks.map((task) => {
    const tokens = task
      .toLowerCase()
      .split(/[^a-z0-9.]+/)
      .filter((w) => w.length > 4);
    if (!tokens.length) return "pending";
    const hits = haystack.filter((h) => tokens.some((t) => h.text.includes(t)));
    if (!hits.length) return "pending";
    if (hits.some((h) => h.status === "done")) return "done";
    if (hits.some((h) => h.status === "running")) return "running";
    return "pending";
  });
}

/**
 * The inspectable plan. It floats above the composer in Plan mode, shows the
 * ordered tasks the agent proposed, lets the user edit/add/remove/reorder them
 * before anything is built, holds the approval checkpoint, and then tracks
 * real progress while the approved plan executes.
 */
export function FloatingPlan({
  plan,
  approved,
  busy,
  steps,
  onApprove,
  onRequestChanges,
  onOpenFull,
  onDismiss,
}: {
  plan: AgentPlan;
  approved: boolean;
  busy: boolean;
  steps: ActivityStep[];
  onApprove: (plan: AgentPlan) => void;
  onRequestChanges: (plan: AgentPlan, change: string) => void;
  onOpenFull: (plan: AgentPlan) => void;
  onDismiss: () => void;
}) {
  const [tasks, setTasks] = useState<string[]>(plan.steps ?? []);
  const [collapsed, setCollapsed] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [changeNote, setChangeNote] = useState("");
  const [askingChanges, setAskingChanges] = useState(false);

  useEffect(() => {
    setTasks(plan.steps ?? []);
  }, [plan]);

  const states = useMemo(
    () => (approved ? taskStates(tasks, steps) : tasks.map(() => "pending" as PlanTaskState)),
    [approved, tasks, steps],
  );
  const doneCount = states.filter((s) => s === "done").length;
  const edited = JSON.stringify(tasks) !== JSON.stringify(plan.steps ?? []);
  const nextPlan: AgentPlan = { ...plan, steps: tasks };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= tasks.length) return;
    const copy = [...tasks];
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    setTasks(copy);
  };

  return (
    <div className="pointer-events-auto mb-3 overflow-hidden rounded-2xl border border-white/40 bg-white/60 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.45)] backdrop-blur-2xl supports-[backdrop-filter]:bg-white/50 dark:border-white/10 dark:bg-white/10">
      <div className="flex items-center gap-2 border-b border-white/40 px-3 py-2 dark:border-white/10">
        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
          {approved ? "Plan running" : "Plan · awaiting approval"}
        </span>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
          {plan.title || "Proposed build"}
        </p>
        <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
          {approved ? `${doneCount}/${tasks.length}` : `${tasks.length} tasks`}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={collapsed ? "Expand plan" : "Collapse plan"}
          onClick={() => setCollapsed((v) => !v)}
        >
          {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Dismiss plan" onClick={onDismiss}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {approved && (
        <div className="h-1 w-full bg-border/60">
          <div
            className="h-full bg-primary transition-[width] duration-500"
            style={{ width: `${tasks.length ? (doneCount / tasks.length) * 100 : 0}%` }}
          />
        </div>
      )}

      {!collapsed && (
        <>
          <ol className="max-h-64 space-y-1 overflow-y-auto p-2">
            {tasks.map((task, i) => (
              <li
                key={`${i}-${task.slice(0, 12)}`}
                className="group flex items-start gap-2 rounded-xl border border-white/50 bg-white/70 px-2.5 py-2 text-xs dark:border-white/10 dark:bg-white/5"
              >
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-border text-[10px] font-semibold text-muted-foreground">
                  {states[i] === "done" ? (
                    <Check className="h-3 w-3 text-success" />
                  ) : states[i] === "running" ? (
                    <Loader2 className="h-3 w-3 animate-spin text-primary" />
                  ) : (
                    i + 1
                  )}
                </span>

                {editingIndex === i ? (
                  <input
                    autoFocus
                    value={task}
                    onChange={(e) =>
                      setTasks(tasks.map((t, idx) => (idx === i ? e.target.value : t)))
                    }
                    onBlur={() => setEditingIndex(null)}
                    onKeyDown={(e) => e.key === "Enter" && setEditingIndex(null)}
                    className="min-w-0 flex-1 rounded-md border border-input bg-background px-2 py-1 text-xs outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    disabled={approved}
                    onClick={() => setEditingIndex(i)}
                    className="min-w-0 flex-1 text-left leading-5 text-foreground disabled:cursor-default"
                  >
                    {task}
                  </button>
                )}

                {!approved && (
                  <span className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                    <Button
                      type="button" variant="ghost" size="icon-sm"
                      aria-label="Move task up" onClick={() => move(i, i - 1)}
                    >
                      <ChevronUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button" variant="ghost" size="icon-sm"
                      aria-label="Move task down" onClick={() => move(i, i + 1)}
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button" variant="ghost" size="icon-sm"
                      aria-label="Remove task"
                      onClick={() => setTasks(tasks.filter((_, idx) => idx !== i))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                    <GripVertical className="hidden h-3.5 w-3.5 text-muted-foreground" />
                  </span>
                )}
              </li>
            ))}
            {!tasks.length && (
              <li className="px-2 py-3 text-xs text-muted-foreground">
                This plan has no tasks yet. Add the first one below.
              </li>
            )}
          </ol>

          {!approved && (
            <div className="px-2 pb-2">
              <Button
                type="button" variant="ghost" size="sm"
                className="text-muted-foreground"
                onClick={() => {
                  setTasks([...tasks, "New task"]);
                  setEditingIndex(tasks.length);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Add task
              </Button>
            </div>
          )}

          {approved ? (
            <p className="border-t border-white/40 px-3 py-2 text-[11px] text-muted-foreground dark:border-white/10">
              {busy
                ? "Running your approved plan. Ticks appear only when a real step reports it."
                : "Run finished. Tasks without a reported step stayed unticked."}
            </p>
          ) : askingChanges ? (
            <div className="border-t border-white/40 p-2.5 dark:border-white/10">
              <textarea
                autoFocus
                rows={2}
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder="What should change before building?"
                className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-xs outline-none"
              />
              <div className="mt-2 flex gap-2">
                <Button
                  size="sm"
                  disabled={!changeNote.trim() || busy}
                  onClick={() => {
                    onRequestChanges(nextPlan, changeNote.trim());
                    setChangeNote("");
                    setAskingChanges(false);
                  }}
                >
                  Send changes
                </Button>
                <Button size="sm" variant="outline" onClick={() => setAskingChanges(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 border-t border-white/40 p-2.5 dark:border-white/10">
              <Button size="sm" disabled={busy || !tasks.length} onClick={() => onApprove(nextPlan)}>
                <Check className="h-3.5 w-3.5" />
                {edited ? "Approve edited plan" : "Approve & build"}
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setAskingChanges(true)}>
                Request changes
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onOpenFull(nextPlan)}>
                See full plan
              </Button>
              {edited && (
                <span className="text-[11px] text-muted-foreground">Edited — approve to build your version</span>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
