import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Plus, Search, ArrowUpRight, X, LayoutGrid, List } from "lucide-react";
import { listProjects } from "@/lib/projects.functions";
import { AnimatedButton, AnimatedIconButton, ShimmerButton } from "@/components/ui/animated-button";
import { AnimatedSidebar } from "@/components/dashboard-v3/animated-sidebar";
import { CommandPalette, openCommandPalette } from "@/components/dashboard-v3/command-palette";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/projects")({
  head: () => ({
    meta: [
      { title: "Projects — Black Whole" },
      { name: "description", content: "Browse and continue your Black Whole projects." },
      { property: "og:title", content: "Projects — Black Whole" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ProjectsPage,
});

const gridVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};

const cardVariants = {
  hidden: { opacity: 0, y: 28, scale: 0.97 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: "spring" as const, stiffness: 300, damping: 26 },
  },
  exit: { opacity: 0, scale: 0.94, transition: { duration: 0.18 } },
};

function ProjectsPage() {
  const fetchProjects = useServerFn(listProjects);
  const reduceMotion = useReducedMotion();
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");

  const { data, isLoading } = useQuery({
    queryKey: ["projects-page"],
    queryFn: async () => await fetchProjects(),
  });

  const projects = useMemo(() => {
    const list = ((data as any[]) ?? []);
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(
      (p) =>
        (p.name ?? "").toLowerCase().includes(q) ||
        (p.prompt ?? "").toLowerCase().includes(q),
    );
  }, [data, search]);

  return (
    <div className="flex min-h-screen bg-[#0A0A0B] text-white">
      <AnimatedSidebar projectCount={projects.length} />
      <CommandPalette />
      <motion.main
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35 }}
        className="flex-1 overflow-y-auto"
      >
        <div className="mx-auto max-w-6xl px-8 py-10">
          {/* Header */}
          <motion.div
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-wrap items-center justify-between gap-4"
          >
            <div>
              <motion.h1
                className="text-3xl font-bold tracking-tight"
                initial={{ opacity: 0, filter: "blur(8px)" }}
                animate={{ opacity: 1, filter: "blur(0px)" }}
                transition={{ duration: 0.55 }}
              >
                Projects
              </motion.h1>
              <p className="mt-1 text-sm text-zinc-500">
                {projects.length} {projects.length === 1 ? "project" : "projects"}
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
                <ShimmerButton icon={<Plus className="size-4" />}>
                  New project
                </ShimmerButton>
              </Link>
            </div>
          </motion.div>

          {/* Toolbar */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="mt-6 flex items-center gap-3"
          >
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
              <motion.input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search projects…"
                whileFocus={reduceMotion ? undefined : { scale: 1.01 }}
                className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-indigo-500/60 focus:bg-white/[0.06] transition-colors"
              />
              {search && (
                <motion.button
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  onClick={() => setSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                  whileHover={{ scale: 1.2, rotate: 90 }}
                  whileTap={{ scale: 0.9 }}
                >
                  <X className="size-4" />
                </motion.button>
              )}
            </div>
            <div className="flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
              {(
                [
                  { v: "grid", icon: LayoutGrid, label: "Grid view" },
                  { v: "list", icon: List, label: "List view" },
                ] as const
              ).map((t) => (
                <motion.button
                  key={t.v}
                  onClick={() => setView(t.v)}
                  aria-label={t.label}
                  className={cn(
                    "relative grid size-9 place-items-center rounded-lg transition-colors",
                    view === t.v ? "text-white" : "text-zinc-500 hover:text-zinc-300",
                  )}
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.92 }}
                >
                  {view === t.v && (
                    <motion.span
                      layoutId="bw-view-toggle"
                      className="absolute inset-0 rounded-lg bg-indigo-500/25 border border-indigo-500/40"
                      transition={{ type: "spring", stiffness: 450, damping: 32 }}
                    />
                  )}
                  <t.icon className="relative z-10 size-4" />
                </motion.button>
              ))}
            </div>
          </motion.div>

          {/* Content */}
          <div className="mt-6">
            {isLoading ? (
              <div className={view === "grid" ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "space-y-3"}>
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <motion.div
                    key={i}
                    className="h-44 rounded-2xl bg-white/[0.04]"
                    animate={{ opacity: [0.35, 0.65, 0.35] }}
                    transition={{ repeat: Infinity, duration: 1.6, delay: i * 0.12 }}
                  />
                ))}
              </div>
            ) : projects.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-16 text-center"
              >
                <motion.div
                  animate={reduceMotion ? undefined : { y: [0, -8, 0] }}
                  transition={{ repeat: Infinity, duration: 3 }}
                  className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-indigo-500/15"
                >
                  <Plus className="size-6 text-indigo-300" />
                </motion.div>
                <h3 className="text-lg font-semibold">
                  {search ? "No matches" : "No projects yet"}
                </h3>
                <p className="mt-1 text-sm text-zinc-500">
                  {search ? "Try a different search." : "Describe an idea and watch it become a website."}
                </p>
                {!search && (
                  <div className="mt-5">
                    <Link to="/agent">
                      <ShimmerButton icon={<Plus className="size-4" />}>
                        Start building
                      </ShimmerButton>
                    </Link>
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                variants={gridVariants}
                initial="hidden"
                animate="show"
                className={view === "grid" ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "space-y-3"}
              >
                <AnimatePresence mode="popLayout">
                  {projects.map((p: any) => (
                    <motion.div
                      key={p.id}
                      variants={cardVariants}
                      exit="exit"
                      layout
                    >
                      <Link to="/workspace/$projectId" params={{ projectId: p.id }}>
                        <motion.div
                          whileHover={reduceMotion ? undefined : { y: -6, scale: 1.015 }}
                          whileTap={{ scale: 0.98 }}
                          transition={{ type: "spring", stiffness: 350, damping: 24 }}
                          className={cn(
                            "group relative overflow-hidden rounded-2xl border border-white/10 bg-[#141416] p-5 cursor-pointer",
                            view === "list" && "flex items-center gap-4",
                          )}
                        >
                          <motion.div
                            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-indigo-500/[0.09] via-transparent to-purple-500/[0.07] opacity-0"
                            whileHover={{ opacity: 1 }}
                          />
                          <div className={view === "list" ? "min-w-0 flex-1" : ""}>
                            <div className="flex items-start justify-between gap-3">
                              <h3 className="truncate text-base font-semibold text-white group-hover:text-indigo-200 transition-colors">
                                {p.name || "Untitled project"}
                              </h3>
                              <motion.span
                                className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/5 text-zinc-500 group-hover:bg-indigo-500 group-hover:text-white transition-colors"
                                whileHover={reduceMotion ? undefined : { rotate: 45, scale: 1.1 }}
                              >
                                <ArrowUpRight className="size-4" />
                              </motion.span>
                            </div>
                            {view === "grid" && (
                              <p className="mt-1.5 line-clamp-2 text-sm text-zinc-500">
                                {p.prompt || "No description"}
                              </p>
                            )}
                            <div className="mt-3 flex items-center gap-2 text-[12px] text-zinc-500">
                              <motion.span
                                className={cn(
                                  "size-1.5 rounded-full",
                                  p.published ? "bg-emerald-400" : "bg-amber-400",
                                )}
                                animate={p.published ? { opacity: [1, 0.5, 1] } : undefined}
                                transition={{ repeat: Infinity, duration: 2 }}
                              />
                              {p.published ? "Published" : "Draft"}
                              <span className="text-zinc-700">•</span>
                              {p.updated_at ? new Date(p.updated_at).toLocaleDateString() : "Recently"}
                            </div>
                          </div>
                        </motion.div>
                      </Link>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </motion.div>
            )}
          </div>
        </div>
      </motion.main>
    </div>
  );
}
