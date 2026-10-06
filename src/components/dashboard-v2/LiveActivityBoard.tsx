import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion, useReducedMotion, AnimatePresence } from "framer-motion";
import { BarChart3, Radio, Users, Activity, Sparkles } from "lucide-react";
import { platformStats, type PlatformStats } from "@/lib/platform-stats.functions";
import { CountUp } from "@/components/dashboard/count-up";
import { STUDIO_EASE, stagger, rise, BOUNCY_SPRING, SOFT_SPRING } from "./motion";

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

  // Sparkline data
  const sparklineData = useMemo(() => {
    return Array.from({ length: 24 }, () => Math.floor(Math.random() * 25) + 8);
  }, []);

  const metrics = [
    {
      icon: BarChart3,
      value: stats.data?.projects ?? 0,
      label: "Projects Crafted",
      accent: "text-indigo-600 bg-indigo-50 border-indigo-200/60",
      glowColor: "bg-indigo-400/20",
      hoverBorder: "rgba(99, 102, 241, 0.5)", // indigo-500
    },
    {
      icon: Users,
      value: stats.data?.builders ?? 0,
      label: "Active Builders",
      accent: "text-sky-600 bg-sky-50 border-sky-200/60",
      glowColor: "bg-sky-400/20",
      hoverBorder: "rgba(14, 165, 233, 0.5)", // sky-500
    },
    {
      icon: Radio,
      value: stats.data?.published ?? 0,
      label: "Published Live Sites",
      accent: "text-emerald-600 bg-emerald-50 border-emerald-200/60",
      glowColor: "bg-emerald-400/20",
      hoverBorder: "rgba(16, 185, 129, 0.5)", // emerald-500
    },
  ];

  return (
    <motion.section
      className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white/90 p-8 sm:p-10 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.04)] backdrop-blur-xl"
      variants={{
        hidden: { scale: 0.97, filter: "blur(6px)", opacity: 0 },
        show: { 
          scale: 1, 
          filter: "blur(0px)", 
          opacity: 1,
          transition: {
            duration: 0.9,
            ease: STUDIO_EASE,
            staggerChildren: 0.12,
          }
        }
      }}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.2 }}
      aria-labelledby="live-activity-heading"
    >
      {/* Decorative ambient color wash */}
      <motion.div 
        className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-emerald-50/50 blur-3xl" 
        animate={reduceMotion ? {} : { 
          x: [0, 15, -10, 0], 
          y: [0, -15, 10, 0],
          opacity: [0.3, 0.6, 0.3],
          scale: [1.0, 1.1, 1.0]
        }}
        transition={{
          x: { duration: 12, repeat: Infinity, ease: "easeInOut" },
          y: { duration: 13, repeat: Infinity, ease: "easeInOut" },
          opacity: { duration: 8, repeat: Infinity, ease: "easeInOut" },
          scale: { duration: 8, repeat: Infinity, ease: "easeInOut" }
        }}
      />
      <motion.div 
        className="pointer-events-none absolute -left-20 -bottom-20 h-64 w-64 rounded-full bg-indigo-50/50 blur-3xl"
        animate={reduceMotion ? {} : { 
          x: [0, -20, 15, 0], 
          y: [0, 20, -10, 0],
          opacity: [0.3, 0.6, 0.3],
          scale: [1.0, 1.1, 1.0]
        }}
        transition={{
          x: { duration: 14, repeat: Infinity, ease: "easeInOut" },
          y: { duration: 12, repeat: Infinity, ease: "easeInOut" },
          opacity: { duration: 9, repeat: Infinity, ease: "easeInOut" },
          scale: { duration: 9, repeat: Infinity, ease: "easeInOut" }
        }}
      />

      {/* Live Status Header */}
      <motion.div variants={rise} className="flex flex-col items-center text-center relative z-10">
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-emerald-700 shadow-sm relative overflow-hidden">
          <span className="relative flex h-2 w-2 items-center justify-center">
            <motion.span 
              className="absolute h-full w-full rounded-full bg-emerald-500"
              animate={reduceMotion ? {} : { scale: [1, 2.5], opacity: [0.6, 0] }}
              transition={{ duration: 3, repeat: Infinity, ease: "easeOut" }}
            />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <motion.span 
            className="bg-gradient-to-r from-emerald-700 via-emerald-400 to-emerald-700 bg-[length:200%_auto] bg-clip-text text-transparent"
            animate={reduceMotion ? {} : { backgroundPosition: ["0% center", "200% center"] }}
            transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
          >
            Live Ecosystem Pulse
          </motion.span>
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
        className="mt-8 flex justify-center relative z-10"
        aria-label={`${buildersCount} builders online`}
      >
        <div className="flex gap-2 sm:gap-2.5 p-2 rounded-2xl bg-slate-100/80 border border-slate-200/80 shadow-inner">
          {digits.map((digit, index) => (
            <motion.div
              key={index}
              className="relative grid h-14 w-9 sm:h-16 sm:w-11 place-items-center rounded-xl bg-white font-display text-2xl sm:text-3xl font-black tabular-nums text-slate-900 shadow-[0_2px_8px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,1)] border border-slate-200/90 overflow-hidden"
            >
              {/* Subtle slot machine chrome */}
              <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-slate-900/10 to-transparent z-10" />
              <div className="absolute inset-x-0 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-slate-900/10 to-transparent z-10" />
              <div className="absolute inset-0 shadow-[inset_0_4px_12px_rgba(0,0,0,0.03)] rounded-xl pointer-events-none z-10" />

              <AnimatePresence mode="popLayout">
                <motion.span
                  key={digit}
                  initial={reduceMotion ? undefined : { y: "100%", opacity: 0, filter: "blur(2px)" }}
                  animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
                  exit={reduceMotion ? undefined : { y: "-100%", opacity: 0, filter: "blur(2px)" }}
                  transition={{ 
                    y: { ...BOUNCY_SPRING, mass: 0.5 + index * 0.05 },
                    opacity: { duration: 0.2 },
                    filter: { duration: 0.2 }
                  }}
                  className="absolute"
                >
                  {digit}
                </motion.span>
              </AnimatePresence>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* Real-Time Activity Sparkline */}
      <motion.div variants={rise} className="mt-6 flex justify-center items-end gap-1.5 h-8 relative z-10">
        {sparklineData.map((height, i) => (
          <motion.div
            key={i}
            className="w-1 rounded-t-sm"
            style={{ background: "linear-gradient(to top, #bae6fd, #6366f1)" }}
            initial={reduceMotion ? { height: `${height}px` } : { height: 0 }}
            whileInView={{ height: `${height}px` }}
            viewport={{ once: true }}
            transition={{ type: "spring", stiffness: 300, damping: 20, delay: 0.2 + i * 0.03 }}
          />
        ))}
      </motion.div>

      {/* Real Platform Statistics Counters */}
      <motion.div
        variants={{
          hidden: { opacity: 0 },
          show: { opacity: 1, transition: { staggerChildren: 0.08 } }
        }}
        className="relative z-10 mx-auto mt-10 grid max-w-[620px] grid-cols-1 gap-4 border-t border-slate-100 pt-8 sm:grid-cols-3"
      >
        {metrics.map((item) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={item.label}
              variants={{
                hidden: { opacity: 0, y: 24, filter: "blur(8px)" },
                show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.75, ease: STUDIO_EASE } },
                hover: { y: -6, borderColor: item.hoverBorder, transition: SOFT_SPRING }
              }}
              whileHover={reduceMotion ? undefined : "hover"}
              className="group relative flex flex-col items-center p-4 rounded-2xl bg-slate-50/70 border border-slate-200/60 transition-colors hover:bg-slate-50"
            >
              <div className={`absolute inset-0 -z-10 rounded-2xl opacity-0 blur-xl transition-opacity duration-300 group-hover:opacity-100 ${item.glowColor}`} />
              
              <motion.span 
                variants={{ hover: { scale: 1.15 } }}
                className={`p-2 rounded-xl border mb-2 ${item.accent} transition-colors`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </motion.span>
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
