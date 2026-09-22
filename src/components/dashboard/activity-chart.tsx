import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { V } from "./v0-theme";

export type LedgerEntry = { delta: number; reason: string | null; created_at: string };

const RANGES = [
  { key: "7d", label: "7 days", days: 7 },
  { key: "30d", label: "30 days", days: 30 },
  { key: "90d", label: "90 days", days: 90 },
] as const;

const SLICE_COLORS = ["#6366f1", "#22d3ee", "#f59e0b", "#f43f5e", "#a78bfa", "#34d399"];

function dayKey(iso: string) {
  return iso.slice(0, 10);
}

function prettyReason(reason: string | null) {
  if (!reason) return "Other";
  return reason.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="rounded-xl px-3 py-2 text-[12px] shadow-xl"
      style={{ background: "var(--d-bg-soft)", border: `1px solid ${V.borderStrong}`, color: V.text }}
    >
      <p style={{ color: V.faint }}>{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey ?? p.name} style={{ color: p.color ?? V.text }}>
          {p.name}: <strong>{p.value}</strong>
        </p>
      ))}
    </div>
  );
}

/**
 * Credit spend over time plus a breakdown of what the credits went on.
 * Both are derived from the real credit ledger — no placeholder series.
 */
export function ActivityChart({ ledger }: { ledger: LedgerEntry[] }) {
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("30d");
  const [mode, setMode] = useState<"area" | "bar">("area");

  const days = RANGES.find((r) => r.key === range)!.days;

  const series = useMemo(() => {
    const buckets = new Map<string, { spent: number; earned: number }>();
    const today = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      buckets.set(d.toISOString().slice(0, 10), { spent: 0, earned: 0 });
    }
    for (const entry of ledger) {
      const key = dayKey(entry.created_at);
      const bucket = buckets.get(key);
      if (!bucket) continue;
      if (entry.delta < 0) bucket.spent += Math.abs(entry.delta);
      else bucket.earned += entry.delta;
    }
    return [...buckets.entries()].map(([date, value]) => ({
      date: new Date(date).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      ...value,
    }));
  }, [ledger, days]);

  const breakdown = useMemo(() => {
    const totals = new Map<string, number>();
    for (const entry of ledger) {
      if (entry.delta >= 0) continue;
      const key = prettyReason(entry.reason);
      totals.set(key, (totals.get(key) ?? 0) + Math.abs(entry.delta));
    }
    return [...totals.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [ledger]);

  const hasSpend = series.some((s) => s.spent > 0 || s.earned > 0);

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"
    >
      <div className="dash-glass rounded-2xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold tracking-[-0.02em]" style={{ color: V.text }}>
              Credit activity
            </h3>
            <p className="text-[12px]" style={{ color: V.faint }}>
              Credits spent and earned, day by day
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg p-0.5" style={{ background: V.panelStrong }}>
              {(["area", "bar"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className="rounded-md px-2.5 py-1 text-[11.5px] font-medium capitalize transition"
                  style={mode === m ? { background: V.panelHover, color: V.text } : { color: V.faint }}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="flex rounded-lg p-0.5" style={{ background: V.panelStrong }}>
              {RANGES.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setRange(r.key)}
                  className="rounded-md px-2.5 py-1 text-[11.5px] font-medium transition"
                  style={range === r.key ? { background: V.panelHover, color: V.text } : { color: V.faint }}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {hasSpend ? (
          <div style={{ height: 264 }}>
            <ResponsiveContainer width="100%" height="100%">
              {mode === "area" ? (
                <AreaChart data={series} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="spentFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366f1" stopOpacity={0.55} />
                      <stop offset="100%" stopColor="#6366f1" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="earnedFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="#22d3ee" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(127,127,150,0.18)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#8b8b9e" }} tickLine={false} axisLine={false} minTickGap={22} />
                  <YAxis tick={{ fontSize: 11, fill: "#8b8b9e" }} tickLine={false} axisLine={false} width={44} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="spent" name="Spent" stroke="#6366f1" strokeWidth={2} fill="url(#spentFill)" />
                  <Area type="monotone" dataKey="earned" name="Earned" stroke="#22d3ee" strokeWidth={2} fill="url(#earnedFill)" />
                </AreaChart>
              ) : (
                <BarChart data={series} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(127,127,150,0.18)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#8b8b9e" }} tickLine={false} axisLine={false} minTickGap={22} />
                  <YAxis tick={{ fontSize: 11, fill: "#8b8b9e" }} tickLine={false} axisLine={false} width={44} />
                  <Tooltip cursor={{ fill: "rgba(127,127,150,0.12)" }} content={<ChartTooltip />} />
                  <Bar dataKey="spent" name="Spent" fill="#6366f1" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="earned" name="Earned" fill="#22d3ee" radius={[5, 5, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="grid h-[264px] place-items-center text-center">
            <div>
              <p className="text-[14px] font-medium" style={{ color: V.text }}>
                No credit activity yet
              </p>
              <p className="mt-1 text-[12.5px]" style={{ color: V.faint }}>
                Build your first project and this chart fills in.
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="dash-glass rounded-2xl p-5">
        <h3 className="text-[15px] font-semibold tracking-[-0.02em]" style={{ color: V.text }}>
          Where credits go
        </h3>
        <p className="text-[12px]" style={{ color: V.faint }}>
          Spend grouped by action
        </p>
        {breakdown.length ? (
          <>
            <div style={{ height: 176 }} className="mt-3">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={breakdown} dataKey="value" nameKey="name" innerRadius={48} outerRadius={74} paddingAngle={3} stroke="none">
                    {breakdown.map((slice, i) => (
                      <Cell key={slice.name} fill={SLICE_COLORS[i % SLICE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-2 space-y-1.5">
              {breakdown.map((slice, i) => (
                <li key={slice.name} className="flex items-center gap-2 text-[12.5px]">
                  <span className="h-2 w-2 rounded-full" style={{ background: SLICE_COLORS[i % SLICE_COLORS.length] }} />
                  <span className="truncate" style={{ color: V.muted }}>
                    {slice.name}
                  </span>
                  <span className="ml-auto font-medium" style={{ color: V.text }}>
                    {slice.value}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-10 text-center text-[12.5px]" style={{ color: V.faint }}>
            Nothing spent yet.
          </p>
        )}
      </div>
    </motion.section>
  );
}
