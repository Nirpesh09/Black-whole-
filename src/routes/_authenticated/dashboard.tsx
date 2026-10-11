import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion, useSpring, useTransform } from "framer-motion";
import {
  FolderOpen,
  Rocket,
  Plug2,
  ArrowUpRight,
  ArrowRight,
  Plus,
  Sparkles,
  Search,
  TrendingUp,
  Activity,
} from "lucide-react";
import { listProjects } from "@/lib/projects.functions";
import { getConnectorStatus } from "@/lib/connector-keys.functions";
import { AnimatedButton, ShimmerButton } from "@/components/ui/animated-button";
import { AnimatedSidebar } from "@/components/dashboard-v3/animated-sidebar";
import {
  CommandPalette,
  openCommandPalette,
} from "@/components/dashboard-v3/command-palette";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Black Whole" },
      { name: "description", content: "Your Black Whole studio overview." },
      { property: "og:title", content: "Dashboard — Black Whole" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DashboardHome,
});

type Project = {
  id: string;
  name?: string;
  prompt?: string;
  published?: boolean;
  created_at?: string;
  updated_at?: string;
};

/* ---------- Spring-animated counter (zero re-render churn) ---------- */
function AnimatedNumber({ value }: { value: number }) {
  const reduceMotion = useReducedMotion();
  const spring = useSpring(0, { stiffness: 90, damping: 22 });
  const display = useTransform(spring, (v) =>
    Math.round(v).toLocaleString("en-US"),
  );
  const [text, setText] = useState("0");

  useEffect(() => {
    if (reduceMotion) {
      setText(value.toLocaleString("en-US"));
      return;
    }
    spring.set(value);
    const unsub = display.on("change", (v) => setText(v));
    return unsub;
  }, [value, spring, display, reduceMotion]);

  return <span className="tabular-nums">{text}</span>;
}

/* ---------- Delta pill (tinted bg + colored text, never raw) ---------- */
function DeltaPill({
  children,
  tone = "up",
}: {
  children: React.ReactNode;
  tone?: "up" | "live" | "neutral";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
        tone === "up" && "bg-emerald-400/10 text-emerald-300",
        tone === "live" && "bg-indigo-400/10 text-indigo-300",
        tone === "neutral" && "bg-white/10 text-zinc-300",
      )}
    >
      {tone === "up" && <TrendingUp className="size-3" />}
      {children}
    </span>
  );
}

/* ---------- Sparkline (SVG, gradient fill) ---------- */
function Sparkline({ data }: { data: number[] }) {
  const id = useId();
  const w = 240;
  const h = 64;
  const max = Math.max(...data, 1);
  const pts = data
    .map(
      (v, i) =>
        `${(i / Math.max(data.length - 1, 1)) * w},${h - (v / max) * (h - 10) - 5}`,
    )
    .join(" ");
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="h-16 w-full"
      aria-hidden
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6366F1" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${h} ${pts} ${w},${h}`} fill={`url(#${id})`} />
      <polyline
        points={pts}
        fill="none"
        stroke="#818CF8"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function timeAgo(iso?: string) {
  if (!iso) return "Recently";
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/* ---------- Bento stat card ---------- */
function BentoCard({
  label,
  children,
  index,
  className,
  delay = 0,
}: {
  label: string;
  children: React.ReactNode;
  index: number;
  className?: string;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={{ opacity: 0, y: 26, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        delay: delay + index * 0.07,
        type: "spring",
        stiffness: 300,
        damping: 27,
      }}
      whileHover={reduceMotion ? undefined : { y: -4 }}
      className={cn(
        "relative overflow-hidden rounded-2xl border border-white/10 bg-[#141416] p-6",
        className,
      )}
    >
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
        {label}
      </div>
      {children}
    </motion.div>
  );
}

/* ---------- Skeleton mirroring bento layout (zero layout shift) ---------- */
function DashboardSkeleton() {
  return (
    <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3" aria-hidden>
      <div className="h-[280px] animate-pulse rounded-2xl bg-white/[0.04] md:col-span-2 md:row-span-2" />
      <div className="h-[132px] animate-pulse rounded-2xl bg-white/[0.04]" />
      <div className="h-[132px] animate-pulse rounded-2xl bg-white/[0.04]" />
      <div className="h-[220px] animate-pulse rounded-2xl bg-white/[0.04] md:col-span-3" />
    </div>
  );
}

/* ---------- Main page ---------- */
function DashboardHome() {
  const fetchProjects = useServerFn(listProjects);
  const fetchConnectors = useServerFn(getConnectorStatus);
  const reduceMotion = useReducedMotion();

  const { data: projectsData, isLoading } = useQuery({
    queryKey: ["dashboard-home-projects"],
    queryFn: async () => await fetchProjects(),
  });
  const { data: connectorData } = useQuery({
    queryKey: ["dashboard-connector-status"],
    queryFn: async () => await fetchConnectors(),
    staleTime: 60_000,
  });

  const list = useMemo(() => (projectsData as Project[] | undefined) ?? [], [projectsData]);
  const published = list.filter((p) => p.published).length;

  const weekAgo = Date.now() - 7 * 864e5;
  const newThisWeek = list.filter(
    (p) => p.created_at && new Date(p.created_at).getTime() > weekAgo,
  ).length;

  const buckets = useMemo(() => {
    const arr = new Array<number>(14).fill(0);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    for (const p of list) {
      if (!p.created_at) continue;
      const d = new Date(p.created_at);
      d.setHours(0, 0, 0, 0);
      const diff = Math.round((now.getTime() - d.getTime()) / 864e5);
      if (diff >= 0 && diff < 14) arr[13 - diff] += 1;
    }
    return arr;
  }, [list]);

  const connectedNames = useMemo(() => {
    const s = (connectorData ?? {}) as Record<string, boolean>;
    const names: string[] = [];
    if (s.github) names.push("GitHub");
    if (s.stripe) names.push("Stripe");
    if (s.notion) names.push("Notion");
    if (s.linear) names.push("Linear");
    return names;
  }, [connectorData]);

  const recent = useMemo(
    () =>
      [...list]
        .sort(
          (a, b) =>
            new Date(b.updated_at ?? b.created_at ?? 0).getTime() -
            new Date(a.updated_at ?? a.created_at ?? 0).getTime(),
        )
        .slice(0, 5),
    [list],
  );

  return (
    <div className="flex min-h-screen bg-[#0A0A0B] text-white">
      <AnimatedSidebar projectCount={list.length} />
      <CommandPalette />
      <motion.main
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35 }}
        className="min-w-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto max-w-6xl px-6 py-8 md:px-8 md:py-10">
          {/* Header */}
          <motion.div
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
            className="flex flex-wrap items-center justify-between gap-4"
          >
            <div>
              <motion.h1
                className="text-3xl font-bold tracking-tight"
                initial={{ opacity: 0, filter: "blur(8px)" }}
                animate={{ opacity: 1, filter: "blur(0px)" }}
                transition={{ duration: 0.55 }}
              >
                Good to see you
              </motion.h1>
              <p className="mt-1 text-sm text-zinc-500">
                Here&apos;s what&apos;s happening in your studio.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <AnimatedButton
                variant="secondary"
                icon={<Search className="size-4" />}
                onClick={openCommandPalette}
              >
                Search
                <kbd className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
                  ⌘K
                </kbd>
              </AnimatedButton>
              <Link to="/agent">
                <ShimmerButton icon={<Sparkles className="size-4" />}>
                  New build
                </ShimmerButton>
              </Link>
            </div>
          </motion.div>

          {/* Bento stats */}
          <div className="mt-8">
            {isLoading ? (
              <DashboardSkeleton />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {/* Hero: projects */}
                <BentoCard
                  label="Total projects"
                  index={0}
                  className="md:col-span-2 md:row-span-2"
                >
                  <div className="mt-3 flex items-end justify-between gap-4">
                    <div className="text-6xl font-light tracking-tight text-white md:text-7xl">
                      <AnimatedNumber value={list.length} />
                    </div>
                    {newThisWeek > 0 && (
                      <DeltaPill>+{newThisWeek} this week</DeltaPill>
                    )}
                  </div>
                  <div className="mt-5">
                    <Sparkline data={buckets} />
                    <div className="mt-1 flex justify-between text-[10px] uppercase tracking-widest text-zinc-600">
                      <span>14 days ago</span>
                      <span>Today</span>
                    </div>
                  </div>
                  <Link
                    to="/projects"
                    className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-indigo-300 transition-colors hover:text-indigo-200"
                  >
                    View all projects <ArrowRight className="size-4" />
                  </Link>
                </BentoCard>

                {/* Published */}
                <BentoCard label="Published" index={1}>
                  <div className="mt-3 flex items-center justify-between">
                    <div className="text-5xl font-light tracking-tight">
                      <AnimatedNumber value={published} />
                    </div>
                    {published > 0 && <DeltaPill tone="live">Live</DeltaPill>}
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-zinc-500">
                    Sites live on the web right now.
                  </p>
                </BentoCard>

                {/* Connected services */}
                <BentoCard label="Connected services" index={2}>
                  <div className="mt-3 flex items-center justify-between">
                    <div className="text-5xl font-light tracking-tight">
                      <AnimatedNumber value={connectedNames.length} />
                    </div>
                    <Plug2 className="size-5 text-zinc-600" />
                  </div>
                  <p className="mt-3 truncate text-xs text-zinc-500">
                    {connectedNames.length > 0
                      ? connectedNames.join(" · ")
                      : "None yet — connect one below."}
                  </p>
                  <Link
                    to="/agent/connectors"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-indigo-300 hover:text-indigo-200"
                  >
                    Manage <ArrowUpRight className="size-3.5" />
                  </Link>
                </BentoCard>

                {/* Activity */}
                <BentoCard
                  label="Recent activity"
                  index={3}
                  className="md:col-span-3"
                >
                  {recent.length === 0 ? (
                    <p className="mt-4 text-sm text-zinc-500">
                      No activity yet — your builds will appear here.
                    </p>
                  ) : (
                    <ul className="mt-2 divide-y divide-white/5">
                      {recent.map((p, i) => (
                        <motion.li
                          key={p.id}
                          initial={{ opacity: 0, x: -12 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.25 + i * 0.06 }}
                        >
                          <Link
                            to="/workspace/$projectId"
                            params={{ projectId: p.id }}
                            className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-white/[0.04]"
                          >
                            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/[0.05] text-zinc-400 transition-colors group-hover:bg-indigo-500/20 group-hover:text-indigo-300">
                              <FolderOpen className="size-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-zinc-200">
                                {p.name || "Untitled project"}
                              </span>
                              <span className="block truncate text-xs text-zinc-600">
                                {p.prompt || "No description"}
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-2 text-xs text-zinc-600">
                              {timeAgo(p.updated_at ?? p.created_at)}
                              <ArrowUpRight className="size-3.5 opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
                            </span>
                          </Link>
                        </motion.li>
                      ))}
                    </ul>
                  )}
                </BentoCard>
              </div>
            )}
          </div>

          {/* Recent projects */}
          {!isLoading && list.length > 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.35 }}
              className="mt-10"
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <Activity className="size-4 text-zinc-500" />
                  Continue building
                </h2>
                <Link to="/projects">
                  <motion.span
                    className="inline-flex cursor-pointer items-center gap-1 text-sm text-indigo-300 hover:text-indigo-200"
                    whileHover={reduceMotion ? undefined : { x: 4 }}
                  >
                    View all <ArrowRight className="size-4" />
                  </motion.span>
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {list.slice(0, 4).map((p, i) => (
                  <motion.div
                    key={p.id}
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4 + i * 0.07, type: "spring", stiffness: 300, damping: 26 }}
                  >
                    <Link to="/workspace/$projectId" params={{ projectId: p.id }}>
                      <motion.div
                        whileHover={reduceMotion ? undefined : { y: -6, scale: 1.015 }}
                        whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                        transition={{ type: "spring", stiffness: 350, damping: 24 }}
                        className="group relative cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-[#141416] p-5"
                      >
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-indigo-500/[0.09] via-transparent to-purple-500/[0.07] opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                        <div className="relative flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="truncate text-base font-semibold text-white transition-colors group-hover:text-indigo-200">
                              {p.name || "Untitled project"}
                            </h3>
                            <p className="mt-1 line-clamp-2 text-sm text-zinc-500">
                              {p.prompt || "No description"}
                            </p>
                          </div>
                          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/5 text-zinc-500 transition-colors group-hover:bg-indigo-500 group-hover:text-white">
                            <ArrowUpRight className="size-4" />
                          </span>
                        </div>
                        <div className="relative mt-4 flex items-center gap-2 text-xs text-zinc-500">
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              p.published ? "bg-emerald-400" : "bg-amber-400",
                            )}
                          />
                          {p.published ? "Published" : "Draft"}
                          <span className="text-zinc-700">•</span>
                          {timeAgo(p.updated_at ?? p.created_at)}
                        </div>
                      </motion.div>
                    </Link>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Empty state */}
          {!isLoading && list.length === 0 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: "spring", stiffness: 280, damping: 26 }}
              className="mt-8 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-12 text-center"
            >
              <motion.div
                animate={reduceMotion ? undefined : { y: [0, -8, 0] }}
                transition={{ repeat: Infinity, duration: 3 }}
                className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-indigo-500/15"
              >
                <Plus className="size-6 text-indigo-300" />
              </motion.div>
              <h3 className="text-lg font-semibold">No projects yet</h3>
              <p className="mt-1 text-sm text-zinc-500">
                Describe an idea and watch it become a website.
              </p>
              <div className="mt-5">
                <Link to="/agent">
                  <ShimmerButton icon={<Sparkles className="size-4" />}>
                    Start building
                  </ShimmerButton>
                </Link>
              </div>
            </motion.div>
          )}

          {/* Quick actions */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="mt-10"
          >
            <h2 className="mb-4 text-lg font-semibold">Quick actions</h2>
            <div className="flex flex-wrap gap-3">
              <Link to="/agent">
                <AnimatedButton variant="secondary" icon={<Sparkles className="size-4" />}>
                  Chat with agent
                </AnimatedButton>
              </Link>
              <Link to="/projects">
                <AnimatedButton variant="secondary" icon={<FolderOpen className="size-4" />}>
                  Browse projects
                </AnimatedButton>
              </Link>
              <Link to="/agent/connectors">
                <AnimatedButton variant="ghost" icon={<Plug2 className="size-4" />}>
                  Connect services
                </AnimatedButton>
              </Link>
              <AnimatedButton
                variant="ghost"
                icon={<Rocket className="size-4" />}
                onClick={openCommandPalette}
              >
                Command palette
                <kbd className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
                  ⌘K
                </kbd>
              </AnimatedButton>
            </div>
          </motion.div>
        </div>
      </motion.main>
    </div>
  );
}
