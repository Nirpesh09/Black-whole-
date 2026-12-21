import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Sparkles,
  Plus,
  X,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  CalendarDays,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import {
  listSavedFacts,
  addSavedFact,
  deleteSavedFact,
  getSessionActivity,
  getDaySummary,
  getAiInstructions,
  saveAiInstructions,
} from "@/lib/agent-workspace.functions";
import { useAgentContext } from "@/components/agent/agent-context";

export const Route = createFileRoute("/_authenticated/agent/memory")({
  component: MemoryRoute,
});

type Fact = { id: string; content: string; memory_type: string | null; created_at: string };
type DaySummary = {
  date: string;
  totalMessages: number;
  conversations: number;
  intents: Record<string, number>;
  prompts: string[];
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function MemoryRoute() {
  const { agentId } = useAgentContext();
  return (
    <div className="space-y-5">
      <Link to="/agent/learned" className="inline-flex rounded-xl border border-border px-4 py-3 text-sm font-medium hover:bg-muted">Manage agent memory and suggestions →</Link>
      <AiInstructions />
      <SavedFacts agentId={agentId} />
      <DailySessions agentId={agentId} />
    </div>
  );
}

/* ---------------- AI Instructions: how the AI should behave, remembered forever ---------------- */
function AiInstructions() {
  const getFn = useServerFn(getAiInstructions);
  const saveFn = useServerFn(saveAiInstructions);
  const [instructions, setInstructions] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = (await getFn()) as { instructions: string };
        if (alive) {
          setInstructions(res.instructions);
          setDraft(res.instructions);
        }
      } catch {
        /* ignore */
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [getFn]);

  async function save() {
    setSaving(true);
    try {
      await saveFn({ data: { instructions: draft.trim() } });
      setInstructions(draft.trim());
      setEditing(false);
      toast.success("AI instructions saved — the agent will remember these forever");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save instructions");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="replit-panel rounded-2xl border border-white/10 p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold font-display text-foreground flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            How the AI should work
          </h2>
          <p className="mt-0.5 text-xs font-mono text-muted-foreground">
            Tell the agent how to behave — tone, rules, preferences. It remembers these forever, across all chats.
          </p>
        </div>
        {!editing && !loading && (
          <button
            onClick={() => setEditing(true)}
            className="replit-run-btn rounded-lg px-3 py-1.5 text-xs font-mono font-semibold text-white transition hover:opacity-90"
          >
            {instructions ? "Edit" : "Add"}
          </button>
        )}
      </div>
      <div className="mt-4">
        {loading ? (
          <div className="flex justify-center py-6">
            <Spinner className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : editing ? (
          <>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={5}
              maxLength={5000}
              placeholder="e.g. Always explain code briefly before making changes."
              className="w-full rounded-xl border border-white/10 bg-black/40 p-3 text-xs font-mono text-foreground placeholder:text-muted-foreground/50 focus:border-primary/50 focus:outline-none"
            />
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => void save()}
                disabled={saving}
                className="replit-run-btn rounded-lg px-4 py-2 text-xs font-mono font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save instructions"}
              </button>
              <button
                onClick={() => {
                  setDraft(instructions);
                  setEditing(false);
                }}
                className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-xs font-mono text-muted-foreground hover:bg-white/10 hover:text-foreground transition"
              >
                Cancel
              </button>
            </div>
          </>
        ) : instructions ? (
          <div className="rounded-xl border border-white/10 bg-[#0d1219] p-4 text-xs font-mono leading-relaxed text-foreground whitespace-pre-wrap">
            {instructions}
          </div>
        ) : (
          <p className="text-xs font-mono text-muted-foreground/70">
            No instructions set yet. Click Add to tell the agent how you want it to work.
          </p>
        )}
      </div>
    </div>
  );
}

/* ---------------- 3A. Saved Facts ---------------- */
function SavedFacts({ agentId }: { agentId: string }) {
  const listFn = useServerFn(listSavedFacts);
  const addFn = useServerFn(addSavedFact);
  const delFn = useServerFn(deleteSavedFact);

  const [facts, setFacts] = useState<Fact[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(true);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const rows = (await listFn({ data: { agentId } })) as Fact[];
        if (alive) setFacts(rows);
      } catch {
        /* ignore */
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [agentId, listFn]);

  async function save() {
    const content = draft.trim();
    if (!content) return;
    try {
      const row = (await addFn({ data: { agentId, content } })) as Fact;
      setFacts((prev) => [row, ...prev]);
      setDraft("");
      setAdding(false);
      toast.success("Fact saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save fact");
    }
  }

  async function remove(id: string) {
    try {
      await delFn({ data: { factId: id } });
      setFacts((prev) => prev.filter((f) => f.id !== id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not remove fact");
    }
  }

  return (
    <div className="replit-panel rounded-2xl border border-white/10 p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold font-display text-foreground flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Saved Facts
          </h2>
          <p className="mt-0.5 text-xs font-mono text-muted-foreground">
            Key facts and user instructions that persist across all conversations.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              setAdding((v) => !v);
              setExpanded(true);
            }}
            className="replit-run-btn flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-mono font-semibold text-white transition hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
          <button
            onClick={() => setExpanded((v) => !v)}
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-muted-foreground transition hover:bg-white/10 hover:text-foreground"
            aria-label="Toggle facts"
          >
            {expanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-4">
          {adding && (
            <div className="mb-4 flex items-center gap-2">
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") save();
                  if (e.key === "Escape") setAdding(false);
                }}
                placeholder="e.g. I prefer minimal, dark-themed interfaces with neon accents"
                className="flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs font-mono text-foreground outline-none focus:border-primary/50"
              />
              <button
                onClick={save}
                className="replit-run-btn rounded-lg px-3 py-2 text-xs font-mono font-semibold text-white"
              >
                Save
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex justify-center py-8">
              <Spinner className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : facts.length === 0 ? (
            <div className="flex flex-col items-center py-8 text-center">
              <div className="mb-3 grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/5 text-primary">
                <Sparkles className="h-5 w-5" />
              </div>
              <p className="text-xs font-mono font-semibold text-foreground">
                No saved facts yet
              </p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                Important facts are automatically extracted during conversations or added manually.
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {facts.map((f) => (
                <span
                  key={f.id}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/10 bg-[#0d1219] px-3 py-1.5 text-xs font-mono text-foreground"
                >
                  <span className="truncate">{f.content}</span>
                  <button
                    onClick={() => remove(f.id)}
                    aria-label="Remove fact"
                    className="shrink-0 text-muted-foreground/60 transition hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- 3B. Daily Sessions ---------------- */
function DailySessions({ agentId }: { agentId: string }) {
  const activityFn = useServerFn(getSessionActivity);
  const summaryFn = useServerFn(getDaySummary);

  const today = new Date();
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [activity, setActivity] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [summary, setSummary] = useState<DaySummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const rows = (await activityFn({ data: { agentId } })) as {
          date: string;
          count: number;
        }[];
        if (!alive) return;
        const map: Record<string, number> = {};
        rows.forEach((r) => (map[r.date] = r.count));
        setActivity(map);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      alive = false;
    };
  }, [agentId, activityFn]);

  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const arr: (Date | null)[] = [];
    for (let i = 0; i < firstDay; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) arr.push(new Date(year, month, d));
    return arr;
  }, [cursor]);

  async function pickDay(d: Date) {
    const key = ymd(d);
    if (!activity[key]) return;
    setSelected(key);
    setLoadingSummary(true);
    try {
      const s = (await summaryFn({ data: { agentId, date: key } })) as DaySummary;
      setSummary(s);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load summary");
    } finally {
      setLoadingSummary(false);
    }
  }

  const todayKey = ymd(today);

  return (
    <div className="replit-panel rounded-2xl border border-white/10 p-6">
      <div className="mb-1 flex items-center gap-2">
        <CalendarDays className="h-4 w-4 text-primary" />
        <h2 className="text-lg font-bold font-display text-foreground">
          Daily Sessions Activity
        </h2>
      </div>
      <p className="mb-4 text-xs font-mono text-muted-foreground">
        Audit trail and daily message volume across all conversations.
      </p>

      <div className="mb-3 flex items-center justify-between">
        <button
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-muted-foreground transition hover:bg-white/10 hover:text-foreground"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="text-xs font-mono font-semibold text-foreground uppercase tracking-wider">
          {MONTHS[cursor.getMonth()]} {cursor.getFullYear()}
        </div>
        <button
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-muted-foreground transition hover:bg-white/10 hover:text-foreground"
          aria-label="Next month"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1 font-mono text-[10px] font-semibold uppercase text-muted-foreground/60">
            {w}
          </div>
        ))}
        {cells.map((d, i) => {
          if (!d) return <div key={`e-${i}`} />;
          const key = ymd(d);
          const has = !!activity[key];
          const isToday = key === todayKey;
          const isSelected = key === selected;
          return (
            <button
              key={key}
              onClick={() => pickDay(d)}
              disabled={!has}
              className={`relative aspect-square rounded-lg font-mono text-xs transition ${
                has ? "hover:border-primary/50 hover:bg-primary/10 cursor-pointer" : "cursor-default text-muted-foreground/30"
              }`}
              style={{
                background: isSelected ? "rgba(56,217,245,0.2)" : isToday ? "rgba(255,255,255,0.06)" : "transparent",
                color: has ? "#f0f4f8" : "inherit",
                border: isToday ? "1px solid #38d9f5" : isSelected ? "1px solid #38d9f5" : "1px solid rgba(255,255,255,0.05)",
                fontWeight: isToday ? 700 : 400,
              }}
            >
              {d.getDate()}
              {has && (
                <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-emerald-400" />
              )}
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="mt-5 rounded-xl border border-white/10 bg-[#0d1219] p-4 font-mono text-xs">
          {loadingSummary ? (
            <div className="flex justify-center py-4">
              <Spinner className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : summary ? (
            <>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">
                  {new Date(summary.date + "T12:00:00").toLocaleDateString(undefined, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </span>
                <span className="rounded bg-primary/15 border border-primary/25 px-2 py-0.5 text-[10px] text-primary">
                  {summary.conversations} conversation{summary.conversations === 1 ? "" : "s"}
                </span>
                <span className="rounded bg-white/5 border border-white/10 px-2 py-0.5 text-[10px] text-muted-foreground">
                  {summary.totalMessages} messages
                </span>
                {Object.entries(summary.intents).map(([k, v]) => (
                  <span key={k} className="rounded bg-white/5 border border-white/10 px-2 py-0.5 text-[10px] text-muted-foreground">
                    {k}: {v}
                  </span>
                ))}
              </div>
              {summary.prompts.length > 0 ? (
                <ul className="space-y-1.5 mt-3 pt-2 border-t border-white/5">
                  {summary.prompts.map((p, i) => (
                    <li key={i} className="flex gap-2 text-xs text-muted-foreground">
                      <span className="text-primary font-bold">&gt;</span>
                      <span className="truncate text-foreground/90">{p}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground/60">
                  No user prompts recorded for this day.
                </p>
              )}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}

