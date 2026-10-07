import { useState, useRef } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { motion, useReducedMotion, useScroll, useTransform, AnimatePresence } from "framer-motion";
import { Gauge, FolderOpen, Github, Zap } from "lucide-react";
import { WarpLogo } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { GithubDialog, useGithubStatus } from "@/components/github/GithubDialog";
import { AnimatedButton } from "./AnimatedButton";
import { CountUp } from "@/components/dashboard/count-up";
import { STUDIO_EASE } from "./motion";

export type StudioTopbarProps = {
  ultraRuns: number;
  showUltra: boolean;
  loading: boolean;
};

function MagneticLogo({ reduceMotion }: { reduceMotion: boolean | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });

  const handleMouse = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduceMotion) return;
    const { clientX, clientY } = e;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const { height, width, left, top } = rect;
    const middleX = clientX - (left + width / 2);
    const middleY = clientY - (top + height / 2);
    setPosition({ x: middleX * 0.2, y: middleY * 0.2 });
  };

  const reset = () => {
    setPosition({ x: 0, y: 0 });
  };

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouse}
      onMouseLeave={reset}
      animate={{ x: position.x, y: position.y }}
      transition={{ type: "spring", stiffness: 150, damping: 15, mass: 0.1 }}
      className="relative group flex items-center justify-center"
    >
      <motion.div
        whileHover={reduceMotion ? undefined : { rotate: [0, -8, 8, 0], scale: 1.08 }}
        transition={{ duration: 0.6, ease: STUDIO_EASE }}
        className="relative z-10"
      >
        <WarpLogo size={30} animated={false} />
      </motion.div>

      {/* Glow */}
      <motion.div
        className="absolute inset-0 rounded-full bg-indigo-500/30 pointer-events-none"
        style={{ filter: "blur(8px)" }}
        initial={{ opacity: 0, scale: 0.8 }}
        whileHover={{ opacity: 0.6, scale: 1.2 }}
        transition={{ duration: 0.3 }}
      />
      
      {/* Particles */}
      {!reduceMotion && (
        <div className="absolute inset-0 pointer-events-none">
          {[...Array(3)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-1 h-1 bg-indigo-400 rounded-full"
              initial={{ opacity: 0, x: 15, y: 15 }}
              whileHover={{ 
                opacity: [0, 1, 0], 
                x: 15 + (Math.random() - 0.5) * 30, 
                y: 15 + (Math.random() - 0.5) * 30,
                scale: [0.5, 1.5, 0.5]
              }}
              transition={{ 
                duration: 1, 
                repeat: Infinity, 
                delay: i * 0.2,
                ease: "easeOut"
              }}
            />
          ))}
        </div>
      )}
    </motion.div>
  );
}

export function StudioTopbar({ ultraRuns, showUltra, loading }: StudioTopbarProps) {
  const [ghOpen, setGhOpen] = useState(false);
  const gh = useGithubStatus();
  const ghConnected = !!gh.data?.connected;
  const routerState = useRouterState();
  const currentPath = routerState.location.pathname;
  const reduceMotion = useReducedMotion();

  const { scrollY } = useScroll();
  const barHeight = useTransform(scrollY, [0, 80], [56, 44]);
  const progressScale = useTransform(scrollY, [0, 2000], [0, 1]);
  const logoScale = useTransform(scrollY, [0, 80], [1, 0.86]);
  const bg = useTransform(scrollY, [0, 80], ["rgba(255, 255, 255, 0.5)", "rgba(255, 255, 255, 0.95)"]);
  const backdropFilter = useTransform(scrollY, [0, 80], ["blur(4px)", "blur(24px)"]);
  const borderColor = useTransform(scrollY, [0, 80], ["rgba(226, 232, 240, 0)", "rgba(226, 232, 240, 0.8)"]);
  const boxShadow = useTransform(scrollY, [0, 80], ["0 0px 0px 0px rgba(15,23,42,0)", "0 2px 16px -3px rgba(15,23,42,0.03)"]);

  const navItems = [
    { to: "/dashboard", label: "Studio", icon: Gauge, exact: true },
    { to: "/projects", label: "Projects", icon: FolderOpen, exact: false },
  ];

  const headerVariants = {
    hidden: { opacity: 0, y: -20, filter: "blur(8px)" },
    visible: { 
      opacity: 1, 
      y: 0, 
      filter: "blur(0px)",
      transition: { duration: 0.7, ease: STUDIO_EASE, staggerChildren: 0.1 } 
    }
  };

  const childVariants = {
    hidden: { opacity: 0, y: -10 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: STUDIO_EASE } }
  };

  return (
    <motion.header
      className="sticky top-0 z-40 w-full border-b"
      style={{ backgroundColor: bg, backdropFilter, borderColor, boxShadow }}
      variants={headerVariants}
      initial="hidden"
      animate="visible"
    >
      <motion.div style={{ height: barHeight }} className="mx-auto flex max-w-[1180px] items-center justify-between gap-4 px-4 sm:px-6">
        {/* Brand Logo & Wordmark */}
        <div className="flex items-center gap-6">
          <motion.div variants={childVariants}>
            <Link
              to="/"
              aria-label="Black Whole Home"
              className="group flex items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <motion.div style={{ scale: logoScale, originX: 0.5, originY: 0.5 }}>
              <MagneticLogo reduceMotion={reduceMotion} />
            </motion.div>
              <span className="font-display text-[19px] font-extrabold tracking-tight text-slate-900 transition-colors group-hover:text-indigo-600">
                BLACK WHOLE
              </span>
              <span className="hidden sm:inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-600 border border-slate-200/60">
                Studio OS
              </span>
            </Link>
          </motion.div>

          {/* Animated Navigation Pill */}
          <motion.nav variants={childVariants} aria-label="Primary" className="flex items-center gap-1 p-0.5 rounded-full bg-slate-100/80 border border-slate-200/60">
            {navItems.map((item) => {
              const isActive = item.exact
                ? currentPath === item.to
                : currentPath.startsWith(item.to);
              const Icon = item.icon;

              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-label={item.label}
                  className="relative px-3.5 py-1 text-[13px] transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-full"
                >
                  {isActive && (
                    <motion.div
                      layoutId="topbar-nav-pill"
                      className="absolute inset-0 rounded-full bg-white shadow-[0_2px_8px_rgba(15,23,42,0.08),0_0_12px_rgba(99,102,241,0.15)] border border-slate-200/80"
                      transition={{ type: "spring", stiffness: 450, damping: 32 }}
                    />
                  )}
                  <motion.span
                    animate={{ fontWeight: isActive ? 700 : 500 }}
                    className={`relative z-10 flex items-center gap-1.5 ${
                      isActive ? "text-slate-900" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.label}
                  </motion.span>
                </Link>
              );
            })}
          </motion.nav>
        </div>

        {/* Action controls */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* GitHub Connection */}
          <motion.div variants={childVariants}>
            <AnimatedButton
              type="button"
              variant="secondary"
              size="icon"
              onClick={() => setGhOpen(true)}
              aria-label={ghConnected ? "GitHub Connected" : "Connect GitHub"}
              title={ghConnected ? "GitHub Connected" : "Connect GitHub"}
              className="relative"
            >
              <Github className="h-4 w-4 text-slate-700" aria-hidden="true" />
              <AnimatePresence mode="popLayout">
                {!ghConnected && !gh.isLoading && (
                  <motion.span
                    key="disconnected"
                    initial={{ scale: 0 }}
                    animate={{ 
                      scale: 1, 
                      boxShadow: ["0 0 0px rgba(245,158,11,0)", "0 0 8px rgba(245,158,11,0.8)", "0 0 0px rgba(245,158,11,0)"]
                    }}
                    exit={{ scale: 0 }}
                    transition={{ boxShadow: { duration: 2, repeat: Infinity } }}
                    className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-500"
                    aria-hidden="true"
                  />
                )}
                {ghConnected && (
                  <motion.span
                    key="connected"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ 
                      scale: 1, 
                      opacity: 1,
                      boxShadow: ["0 0 0px rgba(16,185,129,0)", "0 0 8px rgba(16,185,129,0.8)", "0 0 0px rgba(16,185,129,0)"]
                    }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ 
                      scale: { type: "spring", bounce: 0.6 },
                      boxShadow: { duration: 2, repeat: Infinity } 
                    }}
                    className="absolute right-1 top-1 h-2 w-2 rounded-full bg-emerald-500"
                    aria-hidden="true"
                  >
                    {/* Confetti burst on enter */}
                    <motion.span
                      initial={{ scale: 0, opacity: 1 }}
                      animate={{ scale: 3, opacity: 0 }}
                      transition={{ duration: 0.6, ease: "easeOut" }}
                      className="absolute inset-0 rounded-full bg-emerald-400"
                    />
                  </motion.span>
                )}
              </AnimatePresence>
            </AnimatedButton>
          </motion.div>

          {/* Premium Ultra Runs Meter */}
          {showUltra && (
            <motion.div variants={childVariants}>
              <Link
                to="/usage"
                aria-label="Ultra runs remaining"
                className="group relative flex items-center gap-2 rounded-full border border-amber-200/80 bg-amber-50/70 px-3 py-1.5 transition-all duration-200 hover:bg-amber-100/70 hover:border-amber-300 overflow-hidden"
              >
                {/* Golden shimmer */}
                <motion.div
                  className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-amber-200/30 to-transparent"
                  animate={{ translateX: ["-100%", "200%"] }}
                  transition={{ duration: 2, repeat: Infinity, ease: "linear", repeatDelay: 3 }}
                />
                
                <div className="relative flex items-center justify-center">
                  <motion.div
                    whileHover={{ scale: 1.2, rotate: [0, -10, 10, -10, 0] }}
                    transition={{ duration: 0.4 }}
                  >
                    <Zap className="h-3.5 w-3.5 text-amber-600 fill-amber-500" />
                  </motion.div>
                  {/* Spark */}
                  <motion.div
                    className="absolute inset-0 bg-amber-400 rounded-full blur-sm"
                    initial={{ opacity: 0, scale: 0 }}
                    whileHover={{ opacity: [0, 0.8, 0], scale: [0.5, 1.5, 0.5] }}
                    transition={{ duration: 0.3 }}
                  />
                </div>
                
                <motion.span 
                  key={ultraRuns}
                  initial={{ scale: 1.1, color: "#d97706" }}
                  animate={{ scale: 1, color: "#78350f" }}
                  className="text-[13px] font-bold tabular-nums relative z-10"
                >
                  {loading ? "—" : <CountUp value={ultraRuns} />}
                </motion.span>
                <span className="hidden text-[11.5px] font-medium text-amber-700 sm:inline relative z-10">
                  Ultra runs
                </span>
              </Link>
            </motion.div>
          )}

          {/* Profile UserMenu */}
          <motion.div variants={childVariants}>
            <UserMenu showCredits={false} />
          </motion.div>
        </div>
      </motion.div>

      <GithubDialog open={ghOpen} onOpenChange={setGhOpen} />
      {/* Scroll progress hairline */}
      <motion.div
        className="absolute bottom-0 left-0 h-[2px] w-full origin-left bg-gradient-to-r from-indigo-600 via-sky-500 to-purple-500"
        style={{ scaleX: progressScale, opacity: useTransform(scrollY, [0, 40], [0, 1]) }}
      />
    </motion.header>
  );
}
