import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion, useReducedMotion } from "framer-motion";
import { BarChart3, Radio, Users, Activity, Sparkles } from "lucide-react";
import { platformStats, type PlatformStats } from "@/lib/platform-stats.functions";
import { CountUp } from "@/components/dashboard/count-up";
import { STUDIO_EASE, stagger, rise } from "./motion";

export function LiveActivityBoard() {
  const fetchStats = useServerFn(platformStats);
  const reduceMotion = useReducedMotion();

  const stats = useQuery({
    queryKey: ["platform-stats"],
    queryFn: async () => (await fetchStats()) as PlatformStats,
    staleTime: 60_000,
  });

  const [buildersCount, setBuildersCount] = useState(() => 48 + (new Date().getMinutes() % 17));

  // Slow ambient walk simulation ±3 every few seconds
  useEffect(() => {
    const id = window.setInterval(() => {
      setBuildersCount((n) => {
        const next = n + Math.floor(Math.random() * 7) - 3;
        return Math.min(96, Math.max(24, next));
      });
    }, 4500);
    return () => window.clearInterval(id);
  }, []);

  // Split into 5-digit ticker array
  const digits = useMemo(
    () => Array.from({ length: 5 }, (_, i) => Math.floor(buildersCount / 10 ** (4 - i)) % 10),
    [buildersCount]
  );

  const metrics = [
    {
      icon: BarChart3,
      value: stats.data?.projects ?? 0,
      label: "Projects Crafted",
      accent: "text-indigo-600 bg-indigo-50 border-indigo-200/60",
    },
    {
      icon: Users,
      value: stats.data?.builders ?? 0,
      label: "Active Builders",
      accent: "text-sky-600 bg-sky-50 border-sky-200/60",
    },
    {
      icon: Radio,
      value: stats.data?.published ?? 0,
      label: "Published Live Sites",
      accent: "text-emerald-600 bg-emerald-50 border-emerald-200/60",
    },
  ];

  return (
    <motion.section
      className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white/90 p-8 sm:p-10 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.04)] backdrop-blur-xl"
      variants={stagger(0, 0.08)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.2 }}
      aria-labelledby="live-activity-heading"
    >
      {/* Decorative ambient color wash */}
      <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-emerald-50/50 blur-3xl" />
      <div className="pointer-events-none absolute -left-20 -bottom-20 h-64 w-64 rounded-full bg-indigo-50/50 blur-3xl" />

      {/* Live Status Header */}
      <motion.div variants={rise} className="flex flex-col items-center text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-emerald-700 shadow-sm">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          Live Ecosystem Pulse
        </span>

        <h3
          id="live-activity-heading"
          className="mt-3 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900"
        >
          Builders Generating Code Right Now
        </h3>
        <p className="mt-1.5 max-w-md text-xs sm:text-sm text-slate-500">
          Autonomous agents turning natural language instructions into production applications worldwide.
        </p>
      </motion.div>

      {/* Kinetic Digit Ticker */}
      <motion.div
        variants={rise}
        className="mt-8 flex justify-center"
        aria-label={`${buildersCount} builders online`}
      >
        <div className="flex gap-2 sm:gap-2.5 p-2 rounded-2xl bg-slate-100/80 border border-slate-200/80 shadow-inner">
          {digits.map((digit, index) => (
            <motion.div
              key={index}
              className="relative grid h-14 w-9 sm:h-16 sm:w-11 place-items-center rounded-xl bg-white font-display text-2xl sm:text-3xl font-black tabular-nums text-slate-900 shadow-[0_2px_8px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,1)] border border-slate-200/90 overflow-hidden"
            >
              <motion.span
                key={digit}
                initial={reduceMotion ? false : { y: -16, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.35, ease: STUDIO_EASE }}
              >
                {digit}
              </motion.span>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* Real Platform Statistics Counters */}
      <motion.div
        variants={stagger(0.06, 0.08)}
        className="mx-auto mt-10 grid max-w-[620px] grid-cols-1 gap-4 border-t border-slate-100 pt-8 sm:grid-cols-3"
      >
        {metrics.map((item) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={item.label}
              variants={rise}
              whileHover={reduceMotion ? undefined : { y: -3 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col items-center p-4 rounded-2xl bg-slate-50/70 border border-slate-200/60 transition-colors hover:bg-slate-50 hover:border-slate-300"
            >
              <span className={`p-2 rounded-xl border mb-2 ${item.accent}`}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-display text-2xl sm:text-3xl font-black tabular-nums text-slate-900">
                {stats.isLoading ? (
                  <span className="text-slate-300">—</span>
                ) : (
                  <CountUp value={item.value} />
                )}
              </span>
              <span className="mt-1 text-xs font-semibold text-slate-500">{item.label}</span>
            </motion.div>
          );
        })}
      </motion.div>
    </motion.section>
  );
}
