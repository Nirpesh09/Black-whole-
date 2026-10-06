import { useRef } from "react";
import { motion, useReducedMotion, useMotionValue, useSpring, useTransform, useInView } from "framer-motion";
import type { Variants } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Coins, FolderOpen, Globe, Sparkles } from "lucide-react";
import { CountUp } from "@/components/dashboard/count-up";
import { stagger, STUDIO_EASE } from "./motion";

export interface StudioStatsOverviewProps {
  balance: number;
  allowance: number;
  plan: string;
  projectCount: number;
  publishedCount: number;
  loading: boolean;
}

const iconAnimations = {
  credits: { rotate: [0, -15, 15, -10, 10, 0], transition: { duration: 0.6, ease: "easeInOut" } },
  projects: { scale: [1, 1.25, 0.9, 1.1, 1], transition: { duration: 0.6 } },
  published: { rotate: 360, transition: { duration: 0.7, ease: "easeOut" } },
  plan: { opacity: [1, 0.3, 1, 0.5, 1], scale: [1, 1.15, 1, 1.05, 1], transition: { duration: 0.8 } }
};

const cardEntrance = {
  hidden: { opacity: 0, y: 20, scale: 0.9, filter: "blur(4px)" },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: "blur(0px)",
    transition: {
      duration: 0.7,
      ease: STUDIO_EASE,
    }
  }
};

function StatCard({ card, loading, creditPercent }: { card: any, loading: boolean, creditPercent: number }) {
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLAnchorElement>(null);
  
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  
  const springX = useSpring(x, { stiffness: 400, damping: 30 });
  const springY = useSpring(y, { stiffness: 400, damping: 30 });
  
  const rotateX = useTransform(springY, [-1, 1], [4, -4]);
  const rotateY = useTransform(springX, [-1, 1], [-4, 4]);
  
  const handleMouseMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (reduceMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    const xPct = (mouseX / width) * 2 - 1;
    const yPct = (mouseY / height) * 2 - 1;
    
    x.set(xPct);
    y.set(yPct);
  };
  
  const handleMouseLeave = () => {
    if (reduceMotion) return;
    x.set(0);
    y.set(0);
  };

  const Icon = card.icon;
  const isCredits = card.key === "credits";
  
  const barRef = useRef<HTMLDivElement>(null);
  const isBarInView = useInView(barRef, { once: true, amount: 0.8 });

  const numRef = useRef<HTMLParagraphElement>(null);
  const isNumInView = useInView(numRef, { once: true, amount: 0.8 });

  return (
    <motion.div 
      variants={cardEntrance}
      style={{ perspective: 800 }}
      className="relative block"
    >
      <motion.div
        whileHover="hover"
        style={{
          rotateX: reduceMotion ? 0 : rotateX,
          rotateY: reduceMotion ? 0 : rotateY,
        }}
        className="relative z-10 h-full w-full"
      >
        {/* Hover Glow */}
        <motion.div 
          className={`absolute inset-0 rounded-3xl z-0 bg-gradient-to-br ${card.accent} blur-xl pointer-events-none`}
          initial={{ opacity: 0 }}
          variants={{ hover: { opacity: reduceMotion ? 0 : 0.08 } }}
          transition={{ duration: 0.3 }}
        />

        <Link
          ref={ref}
          to={card.to}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className="group relative flex h-full flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] transition-colors duration-300 hover:border-slate-300 block outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 z-10"
        >
          <div className="flex items-center justify-between">
            <motion.span 
              className={`grid h-9 w-9 place-items-center rounded-xl border shadow-xs ${card.pillBg}`}
              variants={{
                hover: reduceMotion ? {} : iconAnimations[card.key as keyof typeof iconAnimations]
              } as Variants}
            >
              <Icon className="h-4.5 w-4.5" />
            </motion.span>
            
            <span className="grid h-7 w-7 place-items-center rounded-full text-slate-400 group-hover:bg-slate-100 group-hover:text-slate-800 transition-colors">
              <motion.div
                variants={{ hover: reduceMotion ? {} : { x: 2, y: -2 } }}
                transition={{ type: "spring", stiffness: 400, damping: 10 }}
              >
                <ArrowUpRight className="h-4 w-4" />
              </motion.div>
            </span>
          </div>

          <div className="mt-4">
            {card.value !== null ? (
              <div className="flex flex-col">
                <motion.p 
                  ref={numRef}
                  initial={{ scale: 1 }}
                  animate={isNumInView && !reduceMotion ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                  transition={{ duration: 1, times: [0, 0.2, 1], type: "spring", bounce: 0.4 }}
                  className="font-display text-2xl sm:text-3xl font-black tabular-nums text-slate-900 tracking-tight origin-left"
                >
                  {loading ? <span className="text-slate-300">—</span> : <CountUp value={card.value} />}
                </motion.p>
                {isCredits && (
                  <div className="h-1 w-full bg-slate-100 rounded-full mt-2 mb-1 overflow-hidden" ref={barRef}>
                    <motion.div
                      className="h-full bg-gradient-to-r from-indigo-500 to-indigo-600 rounded-full"
                      initial={{ width: "0%" }}
                      animate={isBarInView && !reduceMotion ? { width: `${creditPercent}%` } : { width: reduceMotion ? `${creditPercent}%` : "0%" }}
                      transition={{ type: "spring", stiffness: 40, damping: 12, delay: 0.2 }}
                    />
                  </div>
                )}
              </div>
            ) : (
              <motion.p 
                ref={numRef}
                initial={{ scale: 1 }}
                animate={isNumInView && !reduceMotion ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                transition={{ duration: 1, times: [0, 0.2, 1], type: "spring", bounce: 0.4 }}
                className="font-display text-2xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-600 to-indigo-600 tracking-tight origin-left"
              >
                {card.planDisplay}
              </motion.p>
            )}
            <p className="mt-1 text-xs sm:text-sm font-bold text-slate-700">{card.label}</p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-slate-400">{card.detail}</p>
          </div>
        </Link>
      </motion.div>
    </motion.div>
  );
}

export function StudioStatsOverview({
  balance,
  allowance,
  plan,
  projectCount,
  publishedCount,
  loading,
}: StudioStatsOverviewProps) {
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
      {cards.map((card) => (
        <StatCard 
          key={card.key} 
          card={card} 
          loading={loading} 
          creditPercent={creditPercent} 
        />
      ))}
    </motion.section>
  );
}
