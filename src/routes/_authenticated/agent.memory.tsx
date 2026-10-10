import { createFileRoute } from "@tanstack/react-router";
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
  Loader2,
  CalendarDays,
} from "lucide-react";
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
    <div className="rounded-2xl border p-6" style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold" style={{ color: "#1A1A1A" }}>
            How the AI should work
          </h2>
          <p className="mt-0.5 text-sm" style={{ color: "#6B6B6B" }}>
            Tell the agent how to behave — tone, rules, preferences. It remembers these forever, across all chats.
          </p>
        </div>
        {!editing && !loading && (
          <button
            onClick={() => setEditing(true)}
            className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-white transition hover:opacity-90"
            style={{ background: "#6366F1" }}
          >
            {instructions ? "Edit" : "Add"}
          </button>
        )}
      </div>
      <div className="mt-4">
        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin" style={{ color: "#6366F1" }} />
          </div>
        ) : editing ? (
          <>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={5}
              maxLength={5000}
              placeholder="e.g. Always explain code briefly before making changes."
              className="w-full rounded-xl border p-3 text-sm focus:outline-none focus:ring-2"
              style={{ borderColor: "#E5E5E0", color: "#1A1A1A" }}
            />
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => void save()}
                disabled={saving}
                className="rounded-lg px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
                style={{ background: "#6366F1" }}
              >
                {saving ? "Saving…" : "Save instructions"}
              </button>
              <button
                onClick={() => {
                  setDraft(instructions);
                  setEditing(false);
                }}
                className="rounded-lg border px-4 py-2 text-sm font-medium transition"
                style={{ borderColor: "#E5E5E0", color: "#6B6B6B" }}
              >
                Cancel
              </button>
            </div>
          </>
        ) : instructions ? (
          <div className="rounded-xl p-4 text-sm whitespace-pre-wrap" style={{ background: "#F7F7F5", color: "#1A1A1A" }}>
            {instructions}
          </div>
        ) : (
          <p className="text-sm" style={{ color: "#9A9A94" }}>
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
    <div className="rounded-2xl border p-6" style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold" style={{ color: "#1A1A1A" }}>
            Saved Facts
          </h2>
          <p className="mt-0.5 text-sm" style={{ color: "#6B6B6B" }}>
            Key facts that persist across all conversations.
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              setAdding((v) => !v);
              setExpanded(true);
            }}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-white transition hover:opacity-90"
            style={{ background: "#6366F1" }}
          >
            <Plus className="h-4 w-4" /> Add
          </button>
          <button
            onClick={() => setExpanded((v) => !v)}
            className="rounded-lg p-1.5 transition hover:bg-[#F3F3F1]"
            aria-label="Toggle facts"
          >
            {expanded ? (
              <ChevronDown className="h-4 w-4" style={{ color: "#6B6B6B" }} />
            ) : (
              <ChevronRight className="h-4 w-4" style={{ color: "#6B6B6B" }} />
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
                placeholder="e.g. I prefer minimal, light-themed designs"
                className="flex-1 rounded-lg border px-3 py-2 text-sm outline-none focus:border-[#6366F1]"
                style={{ borderColor: "#E5E5E0", color: "#1A1A1A" }}
              />
              <button
                onClick={save}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-white"
                style={{ background: "#6366F1" }}
              >
                Save
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin" style={{ color: "#6366F1" }} />
            </div>
          ) : facts.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl" style={{ background: "rgba(99,102,241,0.12)" }}>
                <Sparkles className="h-6 w-6" style={{ color: "#6366F1" }} />
              </div>
              <p className="text-sm font-semibold" style={{ color: "#1A1A1A" }}>
                No saved facts
              </p>
              <p className="mt-1 max-w-sm text-sm" style={{ color: "#6B6B6B" }}>
                Important facts are auto-extracted from conversations, or you can add them
                manually.
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {facts.map((f) => (
                <span
                  key={f.id}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-sm"
                  style={{ background: "#F3F3F1", color: "#1A1A1A" }}
                >
                  <span className="truncate">{f.content}</span>
                  <button
                    onClick={() => remove(f.id)}
                    aria-label="Remove fact"
                    className="shrink-0 text-[#9A9A94] transition hover:text-[#DC2626]"
                  >
                    <X className="h-3.5 w-3.5" />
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
    <div className="rounded-2xl border p-6" style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}>
      <div className="mb-1 flex items-center gap-2">
        <CalendarDays className="h-5 w-5" style={{ color: "#6366F1" }} />
        <h2 className="text-lg font-bold" style={{ color: "#1A1A1A" }}>
          Daily Sessions
        </h2>
      </div>
      <p className="mb-4 text-sm" style={{ color: "#6B6B6B" }}>
        A summary of each day's conversations.
      </p>

      <div className="mb-3 flex items-center justify-between">
        <button
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
          className="rounded-lg p-1.5 transition hover:bg-[#F3F3F1]"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-4 w-4" style={{ color: "#6B6B6B" }} />
        </button>
        <div className="text-sm font-semibold" style={{ color: "#1A1A1A" }}>
          {MONTHS[cursor.getMonth()]} {cursor.getFullYear()}
        </div>
        <button
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
          className="rounded-lg p-1.5 transition hover:bg-[#F3F3F1]"
          aria-label="Next month"
        >
          <ChevronRight className="h-4 w-4" style={{ color: "#6B6B6B" }} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1 text-[11px] font-semibold uppercase" style={{ color: "#9A9A94" }}>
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
              className={`relative aspect-square rounded-lg text-sm transition ${
                has ? "hover:bg-[rgba(99,102,241,0.12)]" : "cursor-default"
              }`}
              style={{
                background: isSelected ? "rgba(99,102,241,0.16)" : isToday ? "#F3F3F1" : "transparent",
                color: has ? "#1A1A1A" : "#C4C4BE",
                border: isToday ? "1px solid #6366F1" : "1px solid transparent",
                fontWeight: isToday ? 700 : 400,
              }}
            >
              {d.getDate()}
              {has && (
                <span
                  className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full"
                  style={{ background: "#6366F1" }}
                />
              )}
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="mt-5 rounded-xl border p-4" style={{ borderColor: "#E5E5E0", background: "#FAFAF8" }}>
          {loadingSummary ? (
            <div className="flex justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin" style={{ color: "#6366F1" }} />
            </div>
          ) : summary ? (
            <>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold" style={{ color: "#1A1A1A" }}>
                  {new Date(summary.date + "T12:00:00").toLocaleDateString(undefined, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </span>
                <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ background: "rgba(99,102,241,0.12)", color: "#6366F1" }}>
                  {summary.conversations} conversation{summary.conversations === 1 ? "" : "s"}
                </span>
                <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ background: "#F3F3F1", color: "#6B6B6B" }}>
                  {summary.totalMessages} messages
                </span>
                {Object.entries(summary.intents).map(([k, v]) => (
                  <span key={k} className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ background: "#F3F3F1", color: "#6B6B6B" }}>
                    {k}: {v}
                  </span>
                ))}
              </div>
              {summary.prompts.length > 0 ? (
                <ul className="space-y-1">
                  {summary.prompts.map((p, i) => (
                    <li key={i} className="flex gap-2 text-sm" style={{ color: "#1A1A1A" }}>
                      <span style={{ color: "#9A9A94" }}>•</span>
                      <span className="truncate">{p}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm" style={{ color: "#6B6B6B" }}>
                  No user prompts recorded this day.
                </p>
              )}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
