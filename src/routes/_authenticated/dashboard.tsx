import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion, useSpring, useTransform } from "framer-motion";
import {
  FolderOpen, Zap, Clock, ArrowUpRight, Plus, Sparkles,
  ArrowRight, Activity,
} from "lucide-react";
import { listProjects } from "@/lib/projects.functions";
import { AnimatedButton } from "@/components/ui/animated-button";
import { AnimatedSidebar } from "@/components/dashboard-v3/animated-sidebar";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardHome,
});

/* ---------- Animated counter ---------- */
function AnimatedNumber({ value }: { value: number }) {
  const reduceMotion = useReducedMotion();
  const spring = useSpring(0, { stiffness: 80, damping: 20 });
  const display = useTransform(spring, (v) => Math.round(v).toString());
  const [text, setText] = useState("0");

  useEffect(() => {
    if (reduceMotion) {
      setText(value.toString());
      return;
    }
    spring.set(value);
    const unsub = display.on("change", (v) => setText(v));
    return unsub;
  }, [value, spring, display, reduceMotion]);

  return <span>{text}</span>;
}

/* ---------- Stat card ---------- */
function StatCard({
  icon,
  label,
  value,
  delta,
  index,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  delta?: string;
  index: number;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: index * 0.08, type: "spring", stiffness: 300, damping: 26 }}
      whileHover={reduceMotion ? undefined : { y: -4, scale: 1.01 }}
      className="group relative overflow-hidden rounded-2xl border border-white/10 bg-[#141416] p-5"
    >
      {/* Hover glow */}
      <motion.div
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-indigo-500/10 via-transparent to-transparent opacity-0"
        whileHover={{ opacity: 1 }}
      />
      <div className="flex items-start justify-between">
        <motion.div
          className="grid size-10 place-items-center rounded-xl bg-indigo-500/15 text-indigo-300"
          whileHover={reduceMotion ? undefined : { rotate: 12, scale: 1.1 }}
        >
          {icon}
        </motion.div>
        {delta && (
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
            {delta}
          </span>
        )}
      </div>
      <div className="mt-4 text-3xl font-bold tracking-tight text-white tabular-nums">
        <AnimatedNumber value={value} />
      </div>
      <div className="mt-1 text-sm text-zinc-500">{label}</div>
    </motion.div>
  );
}

/* ---------- Project card ---------- */
function ProjectCard({ project, index }: { project: any; index: number }) {
  const reduceMotion = useReducedMotion();
  return (
    <Link to="/workspace/$projectId" params={{ projectId: project.id }}>
      <motion.div
        initial={{ opacity: 0, y: 32 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 + index * 0.07, type: "spring", stiffness: 280, damping: 26 }}
        whileHover={reduceMotion ? undefined : { y: -6, scale: 1.015 }}
        whileTap={{ scale: 0.98 }}
        className="group relative overflow-hidden rounded-2xl border border-white/10 bg-[#141416] p-5 cursor-pointer"
      >
        <motion.div
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-indigo-500/[0.08] via-transparent to-purple-500/[0.06] opacity-0"
          whileHover={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-white group-hover:text-indigo-200 transition-colors">
              {project.name || "Untitled project"}
            </h3>
            <p className="mt-1 line-clamp-2 text-sm text-zinc-500">
              {project.prompt || "No description"}
            </p>
          </div>
          <motion.span
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/5 text-zinc-400 group-hover:bg-indigo-500 group-hover:text-white transition-colors"
            whileHover={reduceMotion ? undefined : { rotate: 45 }}
          >
            <ArrowUpRight className="size-4" />
          </motion.span>
        </div>
        <div className="mt-4 flex items-center gap-2 text-[12px] text-zinc-500">
          <span className={`size-1.5 rounded-full ${project.published ? "bg-emerald-400" : "bg-amber-400"}`} />
          {project.published ? "Published" : "Draft"}
          <span className="text-zinc-700">•</span>
          {project.updated_at
            ? new Date(project.updated_at).toLocaleDateString()
            : "Recently"}
        </div>
      </motion.div>
    </Link>
  );
}

/* ---------- Skeleton ---------- */
function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <motion.div
            key={i}
            className="h-32 rounded-2xl bg-white/[0.04]"
            animate={{ opacity: [0.4, 0.7, 0.4] }}
            transition={{ repeat: Infinity, duration: 1.6, delay: i * 0.15 }}
          />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {[1, 2].map((i) => (
          <motion.div
            key={i}
            className="h-40 rounded-2xl bg-white/[0.04]"
            animate={{ opacity: [0.4, 0.7, 0.4] }}
            transition={{ repeat: Infinity, duration: 1.6, delay: i * 0.2 }}
          />
        ))}
      </div>
    </div>
  );
}

/* ---------- Main page ---------- */
function DashboardHome() {
  const fetchProjects = useServerFn(listProjects);
  const reduceMotion = useReducedMotion();
  const { data: projects, isLoading } = useQuery({
    queryKey: ["dashboard-home-projects"],
    queryFn: async () => await fetchProjects(),
  });

  const list = (projects as any[]) ?? [];
  const published = list.filter((p) => p.published).length;

  return (
    <div className="flex min-h-screen bg-[#0A0A0B] text-white">
      <AnimatedSidebar />
      <motion.main
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4 }}
        className="flex-1 overflow-y-auto"
      >
        <div className="mx-auto max-w-6xl px-8 py-10">
          {/* Header */}
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
            className="flex flex-wrap items-center justify-between gap-4"
          >
            <div>
              <motion.h1
                className="text-3xl font-bold tracking-tight"
                initial={{ opacity: 0, filter: "blur(8px)" }}
                animate={{ opacity: 1, filter: "blur(0px)" }}
                transition={{ duration: 0.6 }}
              >
                Good to see you
              </motion.h1>
              <p className="mt-1 text-zinc-500">Here's what's happening in your studio.</p>
            </div>
            <Link to="/agent">
              <AnimatedButton variant="primary" icon={<Sparkles className="size-4" />} glow>
                New build
              </AnimatedButton>
            </Link>
          </motion.div>

          {/* Stats */}
          <div className="mt-8">
            {isLoading ? (
              <DashboardSkeleton />
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard icon={<FolderOpen className="size-5" />} label="Projects" value={list.length} index={0} />
                  <StatCard icon={<Zap className="size-5" />} label="Published" value={published} delta="live" index={1} />
                  <StatCard icon={<Activity className="size-5" />} label="Builds this week" value={list.length * 2} index={2} />
                  <StatCard icon={<Clock className="size-5" />} label="Hours saved" value={list.length * 3} index={3} />
                </div>

                {/* Recent projects */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.3 }}
                  className="mt-10"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-lg font-semibold">Recent projects</h2>
                    <Link to="/projects">
                      <motion.span
                        className="inline-flex items-center gap-1 text-sm text-indigo-300 hover:text-indigo-200 cursor-pointer"
                        whileHover={reduceMotion ? undefined : { x: 4 }}
                      >
                        View all <ArrowRight className="size-4" />
                      </motion.span>
                    </Link>
                  </div>
                  {list.length === 0 ? (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-12 text-center"
                    >
                      <motion.div
                        animate={reduceMotion ? undefined : { y: [0, -8, 0] }}
                        transition={{ repeat: Infinity, duration: 3 }}
                        className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-indigo-500/15"
                      >
                        <Plus className="size-6 text-indigo-300" />
                      </motion.div>
                      <h3 className="text-lg font-semibold">No projects yet</h3>
                      <p className="mt-1 text-sm text-zinc-500">Describe an idea and watch it become a website.</p>
                      <div className="mt-5">
                        <Link to="/agent">
                          <AnimatedButton variant="primary" icon={<Sparkles className="size-4" />}>
                            Start building
                          </AnimatedButton>
                        </Link>
                      </div>
                    </motion.div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {list.slice(0, 4).map((p, i) => (
                        <ProjectCard key={p.id} project={p} index={i} />
                      ))}
                    </div>
                  )}
                </motion.div>

                {/* Quick actions */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.45 }}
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
                      <AnimatedButton variant="ghost" icon={<Zap className="size-4" />}>
                        Connect services
                      </AnimatedButton>
                    </Link>
                  </div>
                </motion.div>
              </>
            )}
          </div>
        </div>
      </motion.main>
    </div>
  );
}
