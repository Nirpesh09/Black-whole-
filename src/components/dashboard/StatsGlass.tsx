import { motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Coins, FolderOpen, Globe, Sparkles } from "lucide-react";
import { CountUp } from "./count-up";
import { rise, stagger } from "./studio-motion";

export type StatsGlassProps = {
  balance: number;
  allowance: number;
  plan: string;
  projectCount: number;
  publishedCount: number;
  loading: boolean;
};

/**
 * Mission-control readouts: four glass tiles, each with an icon caught in a
 * gradient chip, an animated count, and a hover bloom that pulls the accent
 * through the border.
 */
export function StatsGlass({
  balance,
  allowance,
  plan,
  projectCount,
  publishedCount,
  loading,
}: StatsGlassProps) {
  const allowanceSafe = Math.max(allowance, 1);
  const percent = Math.round(Math.max(0, Math.min(1, balance / allowanceSafe)) * 100);
  const planLabel = plan ? plan[0].toUpperCase() + plan.slice(1) : "Free";

  const tiles = [
    {
      key: "credits",
      label: "Credits",
      icon: Coins,
      value: balance,
      accent: "from-[#fbbf24] to-[#f59e0b]",
      glow: "rgba(251,191,36,0.35)",
      detail: `${percent}% of ${allowance.toLocaleString()} monthly`,
      to: "/usage" as const,
    },
    {
      key: "projects",
      label: "Projects",
      icon: FolderOpen,
      value: projectCount,
      accent: "from-[#22d3ee] to-[#0ea5e9]",
      glow: "rgba(34,211,238,0.35)",
      detail: projectCount === 1 ? "1 in orbit" : `${projectCount} in orbit`,
      to: "/projects" as const,
    },
    {
      key: "live",
      label: "Live sites",
      icon: Globe,
      value: publishedCount,
      accent: "from-[#a3e635] to-[#22c55e]",
      glow: "rgba(163,230,53,0.35)",
      detail: publishedCount === 1 ? "1 published" : `${publishedCount} published`,
      to: "/projects" as const,
    },
    {
      key: "plan",
      label: "Plan",
      icon: Sparkles,
      value: null,
      accent: "from-[#e879f9] to-[#8b5cf6]",
      glow: "rgba(232,121,249,0.35)",
      detail: `Renews monthly · ${planLabel.toLowerCase()} tier`,
      to: "/pricing" as const,
      planLabel,
    },
  ];

  return (
    <motion.section
      className="grid grid-cols-2 gap-4 xl:grid-cols-4"
      variants={stagger(0, 0.08)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.2 }}
      aria-label="Studio overview"
    >
      {tiles.map((tile) => (
        <motion.div key={tile.key} variants={rise}>
          <Link
            to={tile.to}
            className="glass-tile group relative flex flex-col overflow-hidden p-5 transition-[transform,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5"
            style={{ ["--tile-glow" as string]: tile.glow }}
          >
            <div className="flex items-center justify-between">
              <span
                className={`inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${tile.accent} shadow-lg`}
              >
                <tile.icon className="h-4.5 w-4.5 text-[#06090d]" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <ArrowUpRight
                className="h-4 w-4 text-[#3d4f58] transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#9db0bb]"
                aria-hidden="true"
              />
            </div>
            {tile.value !== null ? (
              <p className="mt-4 font-display text-[30px] font-bold leading-none tracking-tight text-[#f2f7fa]">
                {loading ? <span className="text-[#4d5f68]">—</span> : <CountUp value={tile.value} />}
              </p>
            ) : (
              <p className="mt-4 font-display text-[30px] font-bold leading-none tracking-tight text-transparent bg-clip-text bg-gradient-to-br from-[#e879f9] to-[#8b5cf6]">
                {tile.planLabel}
              </p>
            )}
            <p className="mt-1.5 text-[13px] font-semibold text-[#9fb0b9]">{tile.label}</p>
            <p className="mt-0.5 truncate text-[12px] text-[#5d707a]">{tile.detail}</p>
          </Link>
        </motion.div>
      ))}
    </motion.section>
  );
}
