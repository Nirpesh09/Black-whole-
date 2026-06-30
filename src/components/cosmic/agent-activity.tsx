import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  Brain,
  CheckCircle2,
  Clock,
  Gauge,
  Trash2,
  XCircle,
} from "lucide-react";
import { getAgentActivity, deleteAgentMemory } from "@/lib/warp-agent.functions";

interface Run {
  id: string;
  summary: string;
  output: string | null;
  status: string;
  duration_ms: number | null;
  created_at: string;
}
interface Memory {
  id: string;
  kind: string;
  content: string;
  importance: number;
  created_at: string;
}
interface Metrics {
  totalRuns: number;
  successRate: number;
  avgMs: number;
  memoryCount: number;
}

export interface AgentActivityHandle {
  refresh: () => void;
}

const CARD = { background: "#1e1e3a", borderColor: "rgba(129,140,248,0.18)" };

export function AgentActivity({
  agentId,
  refreshKey,
}: {
  agentId: string;
  refreshKey: number;
}) {
  const fetchActivity = useServerFn(getAgentActivity);
  const deleteMem = useServerFn(deleteAgentMemory);
  const [runs, setRuns] = useState<Run[]>([]);
  const [memory, setMemory] = useState<Memory[]>([]);
  const [metrics, setMetrics] = useState<Metrics>({
    totalRuns: 0,
    successRate: 100,
    avgMs: 0,
    memoryCount: 0,
  });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetchActivity({ data: { agentId } });
      setRuns(res.runs as Run[]);
      setMemory(res.memory as Memory[]);
      setMetrics(res.metrics);
    } finally {
      setLoading(false);
    }
  }, [agentId, fetchActivity]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function removeMemory(id: string) {
    setMemory((prev) => prev.filter((m) => m.id !== id));
    await deleteMem({ data: { memoryId: id } });
  }

  const cards = [
    { label: "Total runs", value: metrics.totalRuns, icon: Activity, color: "#818cf8" },
    { label: "Success rate", value: `${metrics.successRate}%`, icon: Gauge, color: "#34d399" },
    { label: "Avg duration", value: `${(metrics.avgMs / 1000).toFixed(1)}s`, icon: Clock, color: "#fbbf24" },
    { label: "Memories", value: metrics.memoryCount, icon: Brain, color: "#f472b6" },
  ];

  return (
    <div className="space-y-8">
      {/* Metrics */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border p-5" style={CARD}>
            <c.icon className="h-5 w-5" style={{ color: c.color }} />
            <div className="mt-3 text-2xl font-bold">{c.value}</div>
            <div className="text-xs opacity-60">{c.label}</div>
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Activity feed */}
        <section>
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
            <Activity className="h-5 w-5 text-[#818cf8]" /> Activity feed
          </h2>
          {loading ? (
            <p className="text-sm opacity-50">Loading…</p>
          ) : runs.length === 0 ? (
            <p className="rounded-2xl border border-dashed py-10 text-center text-sm opacity-50" style={{ borderColor: "rgba(129,140,248,0.2)" }}>
              No runs yet. Run an automation to see live activity.
            </p>
          ) : (
            <ul className="space-y-3">
              <AnimatePresence initial={false}>
                {runs.map((r) => (
                  <motion.li
                    key={r.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl border p-4"
                    style={CARD}
                  >
                    <div className="flex items-start gap-2">
                      {r.status === "completed" ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-medium">{r.summary}</div>
                        {r.output && (
                          <div className="mt-1 text-xs leading-relaxed opacity-60">{r.output}</div>
                        )}
                        <div className="mt-1.5 text-[11px] opacity-40">
                          {new Date(r.created_at).toLocaleString()}
                          {r.duration_ms != null && ` · ${(r.duration_ms / 1000).toFixed(1)}s`}
                        </div>
                      </div>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </section>

        {/* Memory */}
        <section>
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
            <Brain className="h-5 w-5 text-[#f472b6]" /> Agent memory
          </h2>
          {memory.length === 0 ? (
            <p className="rounded-2xl border border-dashed py-10 text-center text-sm opacity-50" style={{ borderColor: "rgba(129,140,248,0.2)" }}>
              The agent hasn't learned anything yet. It builds memory as it runs.
            </p>
          ) : (
            <ul className="space-y-3">
              <AnimatePresence initial={false}>
                {memory.map((m) => (
                  <motion.li
                    key={m.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="flex items-start justify-between gap-3 rounded-xl border p-4"
                    style={CARD}
                  >
                    <div className="min-w-0">
                      <span className="mb-1 inline-block rounded-full bg-[#6366f1]/15 px-2 py-0.5 text-[10px] uppercase tracking-wide text-[#818cf8]">
                        {m.kind}
                      </span>
                      <div className="text-sm">{m.content}</div>
                    </div>
                    <button
                      onClick={() => removeMemory(m.id)}
                      className="rounded-lg p-1.5 opacity-50 transition hover:bg-white/5 hover:text-red-400 hover:opacity-100"
                      aria-label="Forget memory"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
