import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion } from "framer-motion";
import { BarChart3, Radio, Users } from "lucide-react";
import { platformStats, type PlatformStats } from "@/lib/platform-stats.functions";
import { rise, stagger } from "./studio-motion";

/**
 * Ambient proof, Emergent-style: a green LIVE dot, a slow flipboard ticker
 * of builders creating right now, and the platform's real numbers beneath.
 */
export function LiveBoard() {
  const fetchStats = useServerFn(platformStats);
  const stats = useQuery({
    queryKey: ["platform-stats"],
    queryFn: async () => (await fetchStats()) as PlatformStats,
    staleTime: 60_000,
  });

  const [builders, setBuilders] = useState(() => 48 + (new Date().getMinutes() % 17));

  // A slow ambient walk, ±3 every few seconds — the page feels alive without
  // ever asking the server anything.
  useEffect(() => {
    const id = window.setInterval(() => {
      setBuilders((n) => {
        const next = n + Math.floor(Math.random() * 7) - 3;
        return Math.min(96, Math.max(24, next));
      });
    }, 4200);
    return () => window.clearInterval(id);
  }, []);

  const digits = useMemo(
    () => Array.from({ length: 5 }, (_, i) => Math.floor(builders / 10 ** (4 - i)) % 10),
    [builders],
  );

  const rows: { icon: typeof BarChart3; value: string; label: string }[] = [
    {
      icon: BarChart3,
      value: stats.data ? compact(stats.data.projects) : "—",
      label: "Projects built",
    },
    {
      icon: Users,
      value: stats.data ? compact(stats.data.builders) : "—",
      label: "Builders",
    },
    {
      icon: Radio,
      value: stats.data ? compact(stats.data.published) : "—",
      label: "Live sites",
    },
  ];

  return (
    <motion.section
      className="w-full"
      variants={stagger(0, 0.08)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.2 }}
      aria-labelledby="live-heading"
    >
      <motion.div variants={rise} className="flex flex-col items-center text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-[rgba(163,230,53,0.22)] bg-[rgba(163,230,53,0.05)] px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.2em] text-[#bef264]">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#bef264] opacity-60" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#bef264]" />
          </span>
          Live
        </span>
        <p className="mt-5 text-[13px] text-[#5d707a]">People are building the idea into reality</p>
        <h2
          id="live-heading"
          className="mt-1.5 font-display text-[22px] font-bold tracking-tight text-[#f2f7fa] sm:text-[26px]"
        >
          Builders Creating Right Now
        </h2>
      </motion.div>

      <motion.div variants={rise} className="mt-7 flex justify-center" aria-label={`${builders} builders online`}>
        <div className="flex gap-1.5 sm:gap-2">
          {digits.map((d, i) => (
            <span
              key={i}
              className="grid h-12 w-[30px] place-items-center rounded-md bg-[#15181c] font-display text-[24px] font-bold tabular-nums text-[#dfe8ec] shadow-[inset_0_1px_0_rgba(255,255,255,0.05),inset_0_-2px_0_rgba(0,0,0,0.45)] sm:h-14 sm:w-[36px] sm:text-[30px]"
            >
              {d}
            </span>
          ))}
        </div>
      </motion.div>

      <motion.div
        variants={stagger(0.06, 0.08)}
        className="mx-auto mt-10 grid max-w-[560px] grid-cols-3 gap-4 border-t border-white/[0.06] pt-8"
      >
        {rows.map((row) => {
          const Icon = row.icon;
          return (
            <motion.div key={row.label} variants={rise} className="flex flex-col items-center gap-1.5 text-center">
              <Icon className="h-[17px] w-[17px] text-[#66787f]" aria-hidden="true" />
              <span className="font-display text-[20px] font-bold tabular-nums text-[#f2f7fa] sm:text-[23px]">
                {row.value}
              </span>
              <span className="text-[11.5px] text-[#5d707a]">{row.label}</span>
            </motion.div>
          );
        })}
      </motion.div>
    </motion.section>
  );
}

function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return n.toLocaleString();
}
