import { motion } from "framer-motion";
import { ArrowUpRight, FolderKanban, Globe2, TrendingUp, Zap } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { CountUp } from "./count-up";
import { V, spring } from "./v0-theme";

type Accent = "indigo" | "cyan" | "amber" | "rose";

const ACCENTS: Record<Accent, string> = {
  indigo: V.indigo,
  cyan: V.cyan,
  amber: V.amber,
  rose: V.rose,
};

export function MetricRow({
  totalProjects,
  publishedCount,
  balance,
  usedPct,
  buildCount,
  loading,
}: {
  totalProjects: number;
  publishedCount: number;
  balance: number;
  usedPct: number;
  buildCount: number;
  loading: boolean;
}) {
  const cards = [
    { label: "Total projects", value: totalProjects, detail: "Across your workspace", icon: FolderKanban, accent: "indigo" as const, suffix: "" },
    { label: "Published sites", value: publishedCount, detail: publishedCount ? "Live on the web" : "Ready when you are", icon: Globe2, accent: "cyan" as const, suffix: "" },
    { label: "Credits left", value: balance, detail: `${usedPct}% used this month`, icon: Zap, accent: "amber" as const, suffix: "" },
    { label: "Builds this month", value: buildCount, detail: "Agent runs completed", icon: TrendingUp, accent: "rose" as const, suffix: "" },
  ];

  return (
    <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((c, i) => (
        <MetricCard key={c.label} {...c} delay={0.04 + i * 0.05} loading={loading} />
      ))}
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  accent,
  delay,
  loading,
}: {
  label: string;
  value: number;
  detail: string;
  icon: LucideIcon;
  accent: Accent;
  delay: number;
  loading: boolean;
}) {
  const color = ACCENTS[accent];
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...spring, delay }}
      className="group relative overflow-hidden rounded-2xl p-5"
      style={{ background: V.panel, border: `1px solid ${V.border}` }}
    >
      <div
        className="absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100"
        style={{ background: color }}
      />
      <div className="relative flex items-start justify-between">
        <span
          className="grid h-9 w-9 place-items-center rounded-xl transition group-hover:scale-110"
          style={{ background: `color-mix(in oklch, ${color} 18%, transparent)`, color }}
        >
          <Icon className="h-4 w-4" />
        </span>
        <ArrowUpRight
          className="h-4 w-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          style={{ color: V.faint }}
        />
      </div>
      <p className="relative mt-5 text-[26px] font-semibold tracking-[-0.04em]" style={{ color: V.text }}>
        {loading ? <span style={{ color: V.faint }}>—</span> : <CountUp value={value} />}
      </p>
      <p className="relative mt-0.5 text-[13px] font-medium" style={{ color: V.muted }}>
        {label}
      </p>
      <p className="relative mt-1 text-[11.5px]" style={{ color: V.faint }}>
        {detail}
      </p>
    </motion.div>
  );
}
