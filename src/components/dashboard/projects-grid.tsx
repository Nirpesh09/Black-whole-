import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { ExternalLink, Globe, Layers, Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteProject } from "@/lib/projects.functions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { D, fadeUp, stagger, timeAgo } from "./theme";

export type Project = {
  id: string;
  name: string;
  slug: string | null;
  status: string;
  published: boolean;
  updated_at: string;
  prompt: string | null;
};

type Filter = "all" | "live" | "draft";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "live", label: "Live" },
  { key: "draft", label: "In progress" },
];

const ACCENTS = [D.orange, D.violet, D.sky, D.green, D.amber];

export function ProjectsGrid({ projects, loading }: { projects: Project[]; loading: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [pendingDelete, setPendingDelete] = useState<Project | null>(null);
  const qc = useQueryClient();
  const del = useServerFn(deleteProject);

  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success("Project deleted");
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["badge-state"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not delete project"),
    onSettled: () => setPendingDelete(null),
  });

  const visible = projects.filter((p) =>
    filter === "all" ? true : filter === "live" ? p.published : !p.published,
  );
  const counts = {
    all: projects.length,
    live: projects.filter((p) => p.published).length,
    draft: projects.filter((p) => !p.published).length,
  };

  return (
    <section aria-labelledby="projects-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="projects-heading" className="flex items-center gap-2 text-[15px] font-semibold" style={{ color: D.text }}>
          <Layers className="h-4 w-4" style={{ color: D.orange }} /> Your projects
        </h2>
        <LayoutGroup id="project-filter">
          <div role="tablist" aria-label="Filter projects" className="flex rounded-full border p-1" style={{ borderColor: D.border, background: D.surface }}>
            {FILTERS.map((f) => {
              const active = filter === f.key;
              return (
                <button
                  key={f.key}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  className="relative rounded-full px-3.5 py-1 text-[12.5px] font-medium transition-colors"
                  style={{ color: active ? D.text : D.muted }}
                >
                  {active && (
                    <motion.span
                      layoutId="filter-pill"
                      className="absolute inset-0 rounded-full"
                      style={{ background: "rgba(255,255,255,0.10)" }}
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    />
                  )}
                  <span className="relative">
                    {f.label} <span style={{ color: D.faint }}>{counts[f.key]}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[150px] animate-pulse rounded-2xl" style={{ background: D.surface }} />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-14 text-center"
          style={{ borderColor: D.borderStrong }}
        >
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl" style={{ background: D.orangeSoft, color: D.orange }}>
            <Layers className="h-5 w-5" />
          </div>
          <p className="text-[15px] font-semibold" style={{ color: D.text }}>
            {filter === "all" ? "No projects yet" : filter === "live" ? "Nothing published yet" : "Nothing in progress"}
          </p>
          <p className="mt-1 max-w-sm text-[13px]" style={{ color: D.muted }}>
            {filter === "all"
              ? "Describe an idea above and Warp will build the first version in seconds."
              : "Open a project and hit Publish to put it on the web."}
          </p>
        </motion.div>
      ) : (
        <motion.ul
          key={filter}
          variants={stagger(0.05)}
          initial="hidden"
          animate="show"
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
        >
          <AnimatePresence mode="popLayout">
            {visible.map((p, i) => (
              <ProjectCard
                key={p.id}
                project={p}
                accent={ACCENTS[i % ACCENTS.length]}
                onDelete={() => setPendingDelete(p)}
              />
            ))}
          </AnimatePresence>
        </motion.ul>
      )}

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{pendingDelete?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the project and its chat history. Published copies are taken offline.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (pendingDelete) remove.mutate(pendingDelete.id);
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {remove.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function ProjectCard({ project: p, accent, onDelete }: { project: Project; accent: string; onDelete: () => void }) {
  return (
    <motion.li
      layout
      variants={fadeUp}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.18 } }}
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 26 }}
      className="group relative overflow-hidden rounded-2xl border"
      style={{ borderColor: D.border, background: D.surface }}
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] opacity-70 transition-opacity group-hover:opacity-100"
        style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-30"
        style={{ background: accent }}
      />

      <Link
        to="/workspace/$projectId"
        params={{ projectId: p.id }}
        search={{}}
        className="block p-4 pb-3 outline-none focus-visible:ring-2 focus-visible:ring-white/40"
      >
        <div className="mb-2 flex items-start justify-between gap-3">
          <h3 className="truncate text-[15px] font-semibold" style={{ color: D.text }}>
            {p.name}
          </h3>
          {p.published ? (
            <span
              className="flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold"
              style={{ background: D.greenSoft, borderColor: "rgba(34,197,94,0.3)", color: D.green }}
            >
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" style={{ background: D.green }} />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: D.green }} />
              </span>
              Live
            </span>
          ) : (
            <span className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium capitalize" style={{ background: "rgba(255,255,255,0.08)", color: D.muted }}>
              {p.status}
            </span>
          )}
        </div>
        <p className="line-clamp-2 min-h-[36px] text-[12.5px] leading-relaxed" style={{ color: D.muted }}>
          {p.prompt || "No description"}
        </p>
      </Link>

      <div className="flex items-center justify-between border-t px-4 py-2.5" style={{ borderColor: D.border }}>
        <span className="text-[11.5px]" style={{ color: D.faint }}>
          Edited {timeAgo(p.updated_at)}
        </span>
        <div className="flex items-center gap-1">
          {p.published && p.slug && (
            <Link
              to="/p/$slug"
              params={{ slug: p.slug }}
              target="_blank"
              rel="noreferrer"
              aria-label={`Open live site for ${p.name}`}
              className="flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-white/10"
              style={{ color: D.muted }}
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
          <Link
            to="/workspace/$projectId"
            params={{ projectId: p.id }}
            search={{}}
            aria-label={`Edit ${p.name}`}
            className="flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-white/10"
            style={{ color: D.muted }}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${p.name}`}
            className="flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-red-500/15 hover:text-red-400"
            style={{ color: D.muted }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {p.published && (
        <Globe aria-hidden="true" className="pointer-events-none absolute -bottom-3 -right-3 h-16 w-16 opacity-[0.04]" />
      )}
    </motion.li>
  );
}
