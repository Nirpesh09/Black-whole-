import { motion } from "framer-motion";
import { Award, Flame, Globe, Layers, type LucideIcon } from "lucide-react";
import { CountUp } from "./count-up";
import { D, fadeUp, stagger } from "./theme";

export type Stat = {
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
  color: string;
};

export function buildStats(input: {
  projects: number;
  live: number;
  streak: number;
  badges: number;
  badgesTotal: number;
}): Stat[] {
  return [
    { label: "Projects", value: input.projects, hint: "sites you've started", icon: Layers, color: D.orange },
    { label: "Live sites", value: input.live, hint: "published to the web", icon: Globe, color: D.green },
    { label: "Day streak", value: input.streak, hint: "consecutive active days", icon: Flame, color: D.amber },
    { label: "Badges", value: input.badges, hint: `of ${input.badgesTotal} unlocked`, icon: Award, color: D.violet },
  ];
}

export function StatCards({ stats }: { stats: Stat[] }) {
  return (
    <motion.ul
      variants={stagger(0.07)}
      initial="hidden"
      animate="show"
      className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      aria-label="Account overview"
    >
      {stats.map((s) => (
        <motion.li
          key={s.label}
          variants={fadeUp}
          whileHover={{ y: -4 }}
          transition={{ type: "spring", stiffness: 300, damping: 24 }}
          className="group relative overflow-hidden rounded-2xl border p-4 sm:p-5"
          style={{ borderColor: D.border, background: D.surface }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-40"
            style={{ background: s.color }}
          />
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[12px] font-medium uppercase tracking-[0.12em]" style={{ color: D.faint }}>
              {s.label}
            </span>
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ background: `${s.color}22`, color: s.color }}
            >
              <s.icon className="h-4 w-4" />
            </span>
          </div>
          <div className="text-[32px] font-bold leading-none tracking-tight" style={{ color: D.text }}>
            <CountUp value={s.value} />
          </div>
          <p className="mt-2 text-[12.5px]" style={{ color: D.muted }}>
            {s.hint}
          </p>
        </motion.li>
      ))}
    </motion.ul>
  );
}
