import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";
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

export function StudioTopbar({ ultraRuns, showUltra, loading }: StudioTopbarProps) {
  const [ghOpen, setGhOpen] = useState(false);
  const gh = useGithubStatus();
  const ghConnected = !!gh.data?.connected;
  const routerState = useRouterState();
  const currentPath = routerState.location.pathname;
  const reduceMotion = useReducedMotion();

  const navItems = [
    { to: "/dashboard", label: "Studio", icon: Gauge, exact: true },
    { to: "/projects", label: "Projects", icon: FolderOpen, exact: false },
  ];

  return (
    <motion.header
      className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-white/80 backdrop-blur-xl shadow-[0_2px_16px_-3px_rgba(15,23,42,0.03)]"
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: STUDIO_EASE }}
    >
      <div className="mx-auto flex h-14 max-w-[1180px] items-center justify-between gap-4 px-4 sm:px-6">
        {/* Brand Logo & Wordmark */}
        <div className="flex items-center gap-6">
          <Link
            to="/"
            aria-label="Black Whole Home"
            className="group flex items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <motion.div
              whileHover={reduceMotion ? undefined : { rotate: [0, -8, 8, 0], scale: 1.08 }}
              transition={{ duration: 0.6, ease: STUDIO_EASE }}
              className="relative"
            >
              <WarpLogo size={30} animated={false} />
              <span className="absolute -inset-1 rounded-full bg-indigo-500/10 blur-sm opacity-0 group-hover:opacity-100 transition-opacity" />
            </motion.div>
            <span className="font-display text-[19px] font-extrabold tracking-tight text-slate-900 transition-colors group-hover:text-indigo-600">
              BLACK WHOLE
            </span>
            <span className="hidden sm:inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-600 border border-slate-200/60">
              Studio OS
            </span>
          </Link>

          {/* Animated Navigation Pill */}
          <nav aria-label="Primary" className="flex items-center gap-1 p-0.5 rounded-full bg-slate-100/80 border border-slate-200/60">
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
                  className="relative px-3.5 py-1 text-[13px] font-semibold transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-full"
                >
                  {isActive && (
                    <motion.div
                      layoutId="topbar-nav-pill"
                      className="absolute inset-0 rounded-full bg-white shadow-[0_2px_8px_rgba(15,23,42,0.08)] border border-slate-200/80"
                      transition={{ type: "spring", stiffness: 450, damping: 32 }}
                    />
                  )}
                  <span
                    className={`relative z-10 flex items-center gap-1.5 ${
                      isActive ? "text-slate-900" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Action controls */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* GitHub Connection */}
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
            {!ghConnected && !gh.isLoading && (
              <span
                className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.8)] animate-pulse"
                aria-hidden="true"
              />
            )}
            {ghConnected && (
              <span
                className="absolute right-1 top-1 h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]"
                aria-hidden="true"
              />
            )}
          </AnimatedButton>

          {/* Premium Ultra Runs Meter */}
          {showUltra && (
            <Link
              to="/usage"
              aria-label="Ultra runs remaining"
              className="group flex items-center gap-2 rounded-full border border-amber-200/80 bg-amber-50/70 px-3 py-1.5 transition-all duration-200 hover:bg-amber-100/70 hover:border-amber-300"
            >
              <Zap className="h-3.5 w-3.5 text-amber-600 fill-amber-500 group-hover:scale-110 transition-transform" />
              <span className="text-[13px] font-bold tabular-nums text-amber-900">
                {loading ? "—" : <CountUp value={ultraRuns} />}
              </span>
              <span className="hidden text-[11.5px] font-medium text-amber-700 sm:inline">
                Ultra runs
              </span>
            </Link>
          )}

          {/* Profile UserMenu */}
          <UserMenu showCredits={false} />
        </div>
      </div>

      <GithubDialog open={ghOpen} onOpenChange={setGhOpen} />
    </motion.header>
  );
}
