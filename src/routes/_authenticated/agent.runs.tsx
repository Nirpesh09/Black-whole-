import { watchRun, type RunEvent } from "@/lib/durable-stream";
import { authFetch } from "@/lib/auth-fetch";
// Durable runs — list + live detail. Reopening this page shows the full
// history plus live progress, even for a run started hours ago.
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/agent/runs")({
  component: DurableRunsPage,
});

type Run = {
  id: string;
  goal: string;
  status: string;
  step_count: number;
  max_steps: number;
  tokens_used: number;
  max_tokens_budget: number;
  error: string | null;
  created_at: string;
  acceptance_criteria: string[];
};

type Event = RunEvent;

const STATUS_STYLE: Record<string, string> = {
  queued: "bg-muted text-muted-foreground",
  running: "bg-blue-500/15 text-blue-600",
  verifying: "bg-amber-500/15 text-amber-600",
  completed: "bg-emerald-500/15 text-emerald-600",
  failed: "bg-red-500/15 text-red-600",
  cancelled: "bg-muted text-muted-foreground",
  paused_budget: "bg-orange-500/15 text-orange-600",
};

async function api<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const res = await authFetch("/api/agent-durable", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
  return (await res.json()) as T;
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLE[status] ?? "bg-muted"}`}>
      {status.replace("_", " ")}
    </span>
  );
}

function EventRow({ ev }: { ev: Event }) {
  const p = ev.payload ?? {};
  const tone =
    ev.type === "error"
      ? "text-red-600"
      : ev.type === "tool_result"
        ? "text-emerald-700"
        : ev.type === "tool_call"
          ? "text-blue-700"
          : "text-muted-foreground";
  return (
    <div className="flex gap-3 border-b border-border/50 py-1.5 text-[12.5px]">
      <span className="w-8 shrink-0 text-right text-muted-foreground/60">{ev.seq}</span>
      <span className={`w-20 shrink-0 font-medium ${tone}`}>{ev.type.replace("_", " ")}</span>
      <span className="min-w-0 flex-1 break-words whitespace-pre-wrap">
        {String(
          p.summary ??
            p.message ??
            p.text ??
            (p.name ? `${String(p.name)} ${JSON.stringify(p.args ?? {}).slice(0, 200)}` : JSON.stringify(p).slice(0, 300)),
        ).slice(0, 600)}
      </span>
    </div>
  );
}

function DurableRunsPage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [active, setActive] = useState<Run | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [goal, setGoal] = useState("");
  const [criteria, setCriteria] = useState("");
  const [error, setError] = useState<string | null>(null);
  const stream = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const notifiedRef = useRef<Set<string>>(new Set());

  const loadRuns = useCallback(async () => {
    try {
      const data = await api<{ runs: Run[] }>({ action: "list" });
      setRuns(data.runs ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const openRun = useCallback(
    async (runId: string) => {
      stream.current?.abort();
      stream.current = new AbortController();
      const { signal } = stream.current;
      setError(null);
      try {
        const data = await api<{ run: Run; events: Event[] }>({ action: "get", runId }, signal);
        if (signal.aborted) return;
        setActive(data.run);
        const history = data.events ?? [];
        setEvents(history);
        if (["completed", "failed", "cancelled", "paused_budget"].includes(data.run.status) && history.length < 500) return;
        await watchRun(
          runId,
          history.at(-1)?.seq ?? 0,
          signal,
          (row) => setEvents((prev) => [...prev, row]),
          (status) => setActive((prev) => prev?.id === runId ? { ...prev, status } : prev),
        );
        if (signal.aborted) return;
        void loadRuns();
        const updated = await api<{ run: Run }>({ action: "get", runId }, signal);
        if (!signal.aborted) setActive(updated.run);
      } catch (e) {
        if (!signal.aborted) setError(e instanceof Error ? e.message : String(e));
      }
    },
    [loadRuns],
  );

  useEffect(() => {
    void loadRuns();
    return () => stream.current?.abort();
  }, [loadRuns]);

  // Optional completion notification.
  useEffect(() => {
    for (const r of runs) {
      const terminal = ["completed", "failed"].includes(r.status);
      if (terminal && !notifiedRef.current.has(r.id)) {
        notifiedRef.current.add(r.id);
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification(`Run ${r.status}`, { body: r.goal.slice(0, 120) });
        }
      }
    }
  }, [runs]);

  const create = async () => {
    if (pending || !goal.trim()) return;
    setPending(true);
    setError(null);
    try {
      const list = criteria
        .split("\n")
        .map((c) => c.trim())
        .filter(Boolean);
      const data = await api<{ run: Run }>({
        action: "create",
        goal: goal.trim(),
        acceptanceCriteria: list,
        maxSteps: 12,
      });
      setGoal("");
      setCriteria("");
      await loadRuns();
      void openRun(data.run.id);
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        void Notification.requestPermission();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(false);
    }
  };

  const act = async (action: "cancel" | "resume") => {
    if (!active || pending) return;
    setPending(true);
    try {
      await api({ action, runId: active.id });
      await loadRuns();
      void openRun(active.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold">Durable runs</h1>
          <p className="text-xs text-muted-foreground">
            The agent keeps working on the server after you close the tab.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadRuns()}>
          Refresh
        </Button>
      </header>

      <div className="rounded-xl border border-border p-3">
        <textarea
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="Goal — what should the agent actually accomplish?"
          className="min-h-[64px] w-full resize-y rounded-lg border border-border bg-background p-2 text-sm"
        />
        <textarea
          value={criteria}
          onChange={(e) => setCriteria(e.target.value)}
          placeholder="Acceptance criteria, one per line"
          className="mt-2 min-h-[48px] w-full resize-y rounded-lg border border-border bg-background p-2 text-sm"
        />
        <div className="mt-2 flex justify-end">
          <Button size="sm" disabled={!goal.trim() || pending} onClick={() => void create()}>
            Start run
          </Button>
        </div>
      </div>

      {error && <div className="rounded-lg bg-red-500/10 p-2 text-xs text-red-600">{error}</div>}

      <div className="grid gap-4 md:grid-cols-[320px_1fr]">
        <aside className="max-h-[60vh] overflow-auto rounded-xl border border-border">
          {runs.length === 0 && <p className="p-3 text-xs text-muted-foreground">No runs yet.</p>}
          {runs.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => void openRun(r.id)}
              className={`flex w-full flex-col gap-1 border-b border-border/60 p-3 text-left hover:bg-muted/50 ${
                active?.id === r.id ? "bg-muted/60" : ""
              }`}
            >
              <span className="line-clamp-2 text-[13px] font-medium">{r.goal}</span>
              <span className="flex items-center gap-2">
                <StatusBadge status={r.status} />
                <span className="text-[11px] text-muted-foreground">
                  {r.step_count}/{r.max_steps} steps · {r.tokens_used} tok
                </span>
              </span>
            </button>
          ))}
        </aside>

        <section className="flex min-h-[320px] flex-col rounded-xl border border-border">
          {!active ? (
            <p className="p-4 text-sm text-muted-foreground">Pick a run to see its timeline.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={active.status} />
                    <span className="text-[11px] text-muted-foreground">
                      {active.step_count}/{active.max_steps} steps · {active.tokens_used}/
                      {active.max_tokens_budget} tokens
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[13px]">{active.goal}</p>
                  {active.error && <p className="mt-1 text-[11px] text-red-600">{active.error}</p>}
                </div>
                <div className="flex gap-2">
                  {["queued", "running", "verifying"].includes(active.status) && (
                    <Button size="sm" variant="outline" disabled={pending} onClick={() => void act("cancel")}>
                      Cancel
                    </Button>
                  )}
                  {["paused_budget", "failed", "cancelled"].includes(active.status) && (
                    <Button size="sm" disabled={pending} onClick={() => void act("resume")}>
                      Resume
                    </Button>
                  )}
                </div>
              </div>
              <div className="max-h-[55vh] overflow-auto p-3">
                {events.map((ev) => (
                  <EventRow key={ev.seq} ev={ev} />
                ))}
                {events.length === 0 && (
                  <p className="text-xs text-muted-foreground">Waiting for the first event…</p>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
