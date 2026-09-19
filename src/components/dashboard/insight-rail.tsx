import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";
import {
  BookOpen,
  CheckCircle2,
  GitBranch,
  Globe2,
  Rocket,
  Sparkles,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { V, timeAgo } from "./v0-theme";

export type ActivityItem = {
  id: string;
  title: string;
  published: boolean | null;
  updated_at: string | null;
};

const TEMPLATES: { label: string; icon: LucideIcon; hint: string }[] = [
  { label: "SaaS starter", icon: Rocket, hint: "Auth · billing · dashboard" },
  { label: "AI chatbot", icon: Sparkles, hint: "Streaming chat UI" },
  { label: "Docs site", icon: BookOpen, hint: "MDX + search" },
];

export function InsightRail({
  balance,
  used,
  total,
  activity,
  onTemplate,
}: {
  balance: number;
  used: number;
  total: number;
  activity: ActivityItem[];
  onTemplate: (label: string) => void;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;

  return (
    <div className="space-y-3.5">
      <UsageCard balance={balance} used={used} total={total} pct={pct} />

      {/* Activity */}
      <div className="rounded-2xl p-5" style={{ background: V.panel, border: `1px solid ${V.border}` }}>
        <div className="mb-4 flex items-center gap-2">
          <GitBranch className="h-4 w-4" style={{ color: V.cyan }} />
          <h3 className="text-[14px] font-semibold" style={{ color: V.text }}>
            Recent activity
          </h3>
        </div>
        {activity.length === 0 ? (
          <p className="text-[12.5px]" style={{ color: V.faint }}>
            No activity yet. Your builds will appear here.
          </p>
        ) : (
          <ol className="relative space-y-4 pl-1">
            {activity.slice(0, 5).map((a, i) => (
              <motion.li
                key={a.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.05 * i }}
                className="relative flex gap-3"
              >
                <span
                  className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full"
                  style={{ background: V.panelStrong, color: a.published ? V.emerald : V.amber }}
                >
                  {a.published ? <Globe2 className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium" style={{ color: V.text }}>
                    {a.title}
                  </p>
                  <p className="text-[11px]" style={{ color: V.faint }}>
                    {a.published ? "Published" : "Updated"} · {timeAgo(a.updated_at)}
                  </p>
                </div>
              </motion.li>
            ))}
          </ol>
        )}
      </div>

      {/* Templates */}
      <div className="rounded-2xl p-5" style={{ background: V.panel, border: `1px solid ${V.border}` }}>
        <h3 className="mb-3 text-[14px] font-semibold" style={{ color: V.text }}>
          Start from a template
        </h3>
        <div className="space-y-2">
          {TEMPLATES.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.label}
                type="button"
                onClick={() => onTemplate(t.label)}
                className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-white/[0.05]"
                style={{ border: `1px solid ${V.border}` }}
              >
                <span className="grid h-8 w-8 place-items-center rounded-lg transition group-hover:scale-110" style={{ background: V.panelStrong, color: V.violet }}>
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium" style={{ color: V.text }}>
                    {t.label}
                  </p>
                  <p className="truncate text-[11px]" style={{ color: V.faint }}>
                    {t.hint}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function UsageCard({ balance, used, total, pct }: { balance: number; used: number; total: number; pct: number }) {
  const reduce = useReducedMotion();
  const r = 34;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  return (
    <div
      className="relative overflow-hidden rounded-2xl p-5"
      style={{ background: "linear-gradient(140deg, rgba(99,102,241,0.16), rgba(16,16,22,0.4))", border: `1px solid ${V.border}` }}
    >
      <div className="mb-4 flex items-center gap-2">
        <Zap className="h-4 w-4" style={{ color: V.amber }} />
        <h3 className="text-[14px] font-semibold" style={{ color: V.text }}>
          Credit usage
        </h3>
      </div>
      <div className="flex items-center gap-5">
        <div className="relative h-[84px] w-[84px] shrink-0">
          <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90">
            <circle cx="42" cy="42" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="7" />
            <motion.circle
              cx="42"
              cy="42"
              r={r}
              fill="none"
              stroke="url(#usageGrad)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={circ}
              initial={{ strokeDashoffset: reduce ? offset : circ }}
              animate={{ strokeDashoffset: offset }}
              transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
            />
            <defs>
              <linearGradient id="usageGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#6366f1" />
                <stop offset="100%" stopColor="#22d3ee" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            <span className="text-[18px] font-semibold" style={{ color: V.text }}>
              {pct}%
            </span>
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-[22px] font-semibold tracking-[-0.03em]" style={{ color: V.text }}>
            {balance.toLocaleString()}
          </p>
          <p className="text-[12px]" style={{ color: V.muted }}>
            credits remaining
          </p>
          <p className="mt-1 text-[11px]" style={{ color: V.faint }}>
            {used.toLocaleString()} of {total.toLocaleString()} used
          </p>
        </div>
      </div>
      <Link
        to="/pricing"
        className="mt-4 flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[12.5px] font-semibold transition hover:-translate-y-0.5"
        style={{ background: V.panelStrong, color: V.text, border: `1px solid ${V.border}` }}
      >
        <Sparkles className="h-3.5 w-3.5" style={{ color: V.cyan }} /> Get more credits
      </Link>
    </div>
  );
}
