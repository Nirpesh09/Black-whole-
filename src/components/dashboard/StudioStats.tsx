import { motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Coins, FolderOpen, Radio, Sparkles } from "lucide-react";
import { CountUp } from "./count-up";
import { EASE, rise, stagger } from "./studio-motion";

export type StudioStatsProps = {
  balance: number;
  allowance: number;
  plan: string;
  projectCount: number;
  publishedCount: number;
  loading: boolean;
};

type Tile = {
  key: string;
  label: string;
  icon: typeof Coins;
  value: number;
  accent: string;
  detail: string;
  action: { to: "/projects" | "/usage"; label: string };
};

export function StudioStats({
  balance,
  allowance,
  plan,
  projectCount,
  publishedCount,
  loading,
}: StudioStatsProps) {
  const allowanceSafe = Math.max(allowance, 1);
  const ratio = Math.max(0, Math.min(1, balance / allowanceSafe));
  const percent = Math.round(ratio * 100);
  const planLabel = plan ? plan[0].toUpperCase() + plan.slice(1) : "Free";

  const tiles: Tile[] = [
    {
      key: "projects",
      label: "Projects",
      icon: FolderOpen,
      value: projectCount,
      accent: "#38d9f5",
      detail: projectCount === 1 ? "1 in orbit" : `${projectCount} in orbit`,
      action: { to: "/projects", label: "Open library" },
    },
    {
      key: "live",
      label: "Live",
      icon: Radio,
      value: publishedCount,
      accent: "#d9ffb5",
      detail: publishedCount ? "Published to the web" : "Nothing published yet",
      action: { to: "/usage", label: "See activity" },
    },
  ];

  return (
    <motion.section
      className="studio-panel overflow-hidden"
      variants={stagger(0, 0.06)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.3 }}
      aria-label="Account overview"
    >
      <div className="grid gap-px bg-[rgba(145,213,225,0.1)] sm:grid-cols-2 xl:grid-cols-4">
        {/* Credits — the one tile that gets the full meter treatment. */}
        <motion.div
          variants={rise}
          className="group relative flex flex-col bg-[#0a0e12]/85 p-5 transition-colors duration-500 hover:bg-[#0d1216]/90 sm:p-6"
        >
          <div className="flex items-center justify-between">
            <span className="studio-eyebrow">Credits</span>
            <Coins className="h-4 w-4 text-[#38d9f5]/70" aria-hidden="true" />
          </div>

          <p className="mt-4 font-display text-[34px] font-bold leading-none tracking-tight text-[#f2f7fa] tabular-nums">
            {loading ? (
              <span className="inline-block h-8 w-20 animate-pulse rounded bg-white/10" />
            ) : (
              <CountUp value={balance} />
            )}
          </p>
          <p className="mt-1.5 text-[13px] text-[#7f939d]">
            of {allowance.toLocaleString()} this month
          </p>

          <div className="mt-auto pt-5">
            <div className="studio-meter h-1.5 w-full">
              <motion.div
                className="studio-meter__fill"
                initial={{ width: 0 }}
                whileInView={{ width: `${percent}%` }}
                viewport={{ once: true, amount: 0.6 }}
                transition={{ duration: 1.2, ease: EASE, delay: 0.2 }}
              />
            </div>
            <p className="mt-2 font-mono text-[11px] text-[#5d707a]">{percent}% remaining</p>
          </div>
        </motion.div>

        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <motion.div
              key={tile.key}
              variants={rise}
              className="group relative flex flex-col bg-[#0a0e12]/85 p-5 transition-colors duration-500 hover:bg-[#0d1216]/90 sm:p-6"
            >
              <div className="flex items-center justify-between">
                <span className="studio-eyebrow">{tile.label}</span>
                <Icon
                  className="h-4 w-4 opacity-70"
                  style={{ color: tile.accent }}
                  aria-hidden="true"
                />
              </div>
              <p className="mt-4 font-display text-[34px] font-bold leading-none tracking-tight text-[#f2f7fa] tabular-nums">
                {loading ? (
                  <span className="inline-block h-8 w-14 animate-pulse rounded bg-white/10" />
                ) : (
                  <CountUp value={tile.value} />
                )}
              </p>
              <p className="mt-1.5 text-[13px] text-[#7f939d]">{tile.detail}</p>
              {/* Keeps the row's baseline even — the credits tile carries a
                  meter here, so every tile needs something at the same depth. */}
              <Link
                to={tile.action.to}
                className="mt-auto inline-flex items-center gap-1 pt-5 text-[12.5px] font-medium text-[#6d818b] transition-colors duration-300 hover:text-[#38d9f5]"
              >
                {tile.action.label}
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </motion.div>
          );
        })}

        {/* Plan — the only tile that asks for something back. */}
        <motion.div
          variants={rise}
          className="group relative overflow-hidden bg-[#0a0e12]/85 p-5 transition-colors duration-500 hover:bg-[#0d1216]/90 sm:p-6"
        >
          <div
            className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-0 blur-2xl transition-opacity duration-700 group-hover:opacity-100"
            style={{
              background: "radial-gradient(circle, rgba(167,139,250,0.5), transparent 70%)",
            }}
            aria-hidden="true"
          />
          <div className="flex items-center justify-between">
            <span className="studio-eyebrow">Plan</span>
            <Sparkles className="h-4 w-4 text-[#a78bfa]/80" aria-hidden="true" />
          </div>
          <p className="mt-4 font-display text-[34px] font-bold leading-none tracking-tight text-[#f2f7fa]">
            {planLabel}
          </p>
          <Link
            to="/pricing"
            className="group/link mt-auto inline-flex items-center gap-1 pt-5 text-[13px] font-medium text-[#a78bfa] transition-colors hover:text-[#c4b5fd]"
          >
            {plan === "free" ? "Upgrade for more credits" : "Manage plan"}
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5" />
          </Link>
        </motion.div>
      </div>
    </motion.section>
  );
}
