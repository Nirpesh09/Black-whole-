import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Zap, CalendarClock, ArrowUpRight } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { CountUp } from "./count-up";
import { D } from "./theme";

type Activity = { delta: number; reason: string; created_at: string };

export type CreditsData = {
  balance: number;
  monthlyAllowance: number;
  monthlySpend: number;
  usedPercent: number;
  nextReset: string;
  recentActivity: Activity[];
};

/** Bucket ledger debits into the last 14 days for the sparkline. */
function spendSeries(activity: Activity[], days = 14) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const buckets = Array.from({ length: days }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (days - 1 - i));
    return { key: d.toISOString().slice(0, 10), label: d.toLocaleDateString("en-US", { weekday: "short" }), spend: 0 };
  });
  const index = new Map(buckets.map((b, i) => [b.key, i]));
  for (const a of activity) {
    if (a.delta >= 0) continue;
    const i = index.get(a.created_at.slice(0, 10));
    if (i !== undefined) buckets[i].spend += Math.abs(a.delta);
  }
  return buckets;
}

const RADIUS = 54;
const CIRC = 2 * Math.PI * RADIUS;

export function CreditsPanel({ data, plan }: { data?: CreditsData; plan: string }) {
  const balance = data?.balance ?? 0;
  const allowance = data?.monthlyAllowance ?? 500;
  const remainingPct = data ? Math.max(0, Math.min(100, 100 - data.usedPercent)) : 0;
  const isLow = data ? data.usedPercent >= 80 : false;
  const ringColor = isLow ? D.amber : D.orange;
  const series = spendSeries(data?.recentActivity ?? []);
  const nextReset = data?.nextReset
    ? new Date(data.nextReset).toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : "—";

  return (
    <section
      aria-labelledby="credits-heading"
      className="relative flex h-full flex-col overflow-hidden rounded-2xl border p-5"
      style={{ borderColor: D.border, background: D.surface }}
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 id="credits-heading" className="flex items-center gap-2 text-[14px] font-semibold" style={{ color: D.text }}>
          <Zap className="h-4 w-4" style={{ color: D.orange }} /> Credits
        </h2>
        <Link to="/usage" className="flex items-center gap-1 text-[12px] transition-colors hover:text-white" style={{ color: D.muted }}>
          Details <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="flex items-center gap-5">
        <div className="relative h-[128px] w-[128px] shrink-0" role="img" aria-label={`${remainingPct}% of monthly credits remaining`}>
          <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
            <circle cx="64" cy="64" r={RADIUS} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" />
            <motion.circle
              cx="64"
              cy="64"
              r={RADIUS}
              fill="none"
              stroke={ringColor}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={CIRC}
              initial={{ strokeDashoffset: CIRC }}
              animate={{ strokeDashoffset: CIRC - (CIRC * remainingPct) / 100 }}
              transition={{ duration: 1.3, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
              style={{ filter: `drop-shadow(0 0 10px ${ringColor}88)` }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[26px] font-bold leading-none" style={{ color: D.text }}>
              <CountUp value={balance} />
            </span>
            <span className="mt-1 text-[11px]" style={{ color: D.faint }}>
              of {allowance}
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <p className="text-[12px]" style={{ color: D.faint }}>Spent this month</p>
            <p className="text-[18px] font-semibold" style={{ color: D.text }}>
              <CountUp value={data?.monthlySpend ?? 0} /> <span className="text-[12px] font-normal" style={{ color: D.muted }}>credits</span>
            </p>
          </div>
          <div className="flex items-center gap-2 text-[12px]" style={{ color: D.muted }}>
            <CalendarClock className="h-3.5 w-3.5" /> Resets {nextReset}
          </div>
          {plan !== "pro" && (
            <Link
              to="/pricing"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold text-white transition-transform hover:scale-[1.03]"
              style={{ background: D.orange }}
            >
              <Zap className="h-3 w-3" /> Go unlimited
            </Link>
          )}
        </div>
      </div>

      <div className="mt-5 flex-1">
        <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: D.faint }}>
          Last 14 days
        </p>
        <div className="h-[84px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 6, right: 0, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={D.orange} stopOpacity={0.5} />
                  <stop offset="100%" stopColor={D.orange} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="label" hide />
              <Tooltip
                cursor={{ stroke: "rgba(255,255,255,0.15)" }}
                contentStyle={{ background: "#16120F", border: `1px solid ${D.border}`, borderRadius: 10, fontSize: 12, color: D.text }}
                labelStyle={{ color: D.muted }}
                formatter={(v: number) => [`${v} credits`, "Spent"]}
              />
              <Area
                type="monotone"
                dataKey="spend"
                stroke={D.orange}
                strokeWidth={2}
                fill="url(#spendFill)"
                isAnimationActive
                animationDuration={1200}
                animationEasing="ease-out"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
