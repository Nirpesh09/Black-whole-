import { motion, useReducedMotion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Coins, FolderOpen, Globe, Sparkles } from "lucide-react";
import { CountUp } from "@/components/dashboard/count-up";
import { rise, stagger, STUDIO_EASE } from "./motion";

export interface StudioStatsOverviewProps {
  balance: number;
  allowance: number;
  plan: string;
  projectCount: number;
  publishedCount: number;
  loading: boolean;
}

export function StudioStatsOverview({
  balance,
  allowance,
  plan,
  projectCount,
  publishedCount,
  loading,
}: StudioStatsOverviewProps) {
  const reduceMotion = useReducedMotion();
  const safeAllowance = Math.max(allowance, 1);
  const creditPercent = Math.round(Math.max(0, Math.min(1, balance / safeAllowance)) * 100);
  const planLabel = plan ? plan.charAt(0).toUpperCase() + plan.slice(1) : "Free";

  const cards = [
    {
      key: "credits",
      label: "AI Credits",
      icon: Coins,
      value: balance,
      detail: `${creditPercent}% of ${allowance.toLocaleString()} remaining`,
      accent: "from-amber-500 to-amber-600",
      pillBg: "bg-amber-50 text-amber-700 border-amber-200",
      to: "/usage" as const,
    },
    {
      key: "projects",
      label: "Workspaces",
      icon: FolderOpen,
      value: projectCount,
      detail: projectCount === 1 ? "1 active build" : `${projectCount} active builds`,
      accent: "from-indigo-500 to-indigo-600",
      pillBg: "bg-indigo-50 text-indigo-700 border-indigo-200",
      to: "/projects" as const,
    },
    {
      key: "published",
      label: "Live Sites",
      icon: Globe,
      value: publishedCount,
      detail: publishedCount === 1 ? "1 deployed domain" : `${publishedCount} deployed domains`,
      accent: "from-emerald-500 to-emerald-600",
      pillBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
      to: "/projects" as const,
    },
    {
      key: "plan",
      label: "Current Tier",
      icon: Sparkles,
      value: null,
      planDisplay: planLabel,
      detail: "Renews monthly · Full capability",
      accent: "from-purple-500 to-indigo-600",
      pillBg: "bg-purple-50 text-purple-700 border-purple-200",
      to: "/pricing" as const,
    },
  ];

  return (
    <motion.section
      className="grid grid-cols-2 gap-4 lg:grid-cols-4 w-full"
      variants={stagger(0, 0.06)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.2 }}
      aria-label="Studio Quick Stats"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <motion.div key={card.key} variants={rise}>
            <Link
              to={card.to}
              className="group relative flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] transition-all duration-300 hover:border-slate-300 hover:shadow-[0_16px_36px_-8px_rgba(15,23,42,0.08)] block outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <div className="flex items-center justify-between">
                <span className={`grid h-9 w-9 place-items-center rounded-xl border shadow-xs ${card.pillBg}`}>
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="grid h-7 w-7 place-items-center rounded-full text-slate-400 group-hover:bg-slate-100 group-hover:text-slate-800 transition-colors">
                  <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </div>

              <div className="mt-4">
                {card.value !== null ? (
                  <p className="font-display text-2xl sm:text-3xl font-black tabular-nums text-slate-900 tracking-tight">
                    {loading ? <span className="text-slate-300">—</span> : <CountUp value={card.value} />}
                  </p>
                ) : (
                  <p className="font-display text-2xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-600 to-indigo-600 tracking-tight">
                    {card.planDisplay}
                  </p>
                )}
                <p className="mt-1 text-xs sm:text-sm font-bold text-slate-700">{card.label}</p>
                <p className="mt-0.5 truncate text-[11px] font-medium text-slate-400">{card.detail}</p>
              </div>
            </Link>
          </motion.div>
        );
      })}
    </motion.section>
  );
}
