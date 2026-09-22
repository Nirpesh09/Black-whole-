import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { ExternalLink, FolderPlus, Loader2, Sparkles } from "lucide-react";
import { V, spring, timeAgo } from "./v0-theme";

export type GalleryProject = {
  id: string;
  title: string;
  description: string | null;
  published: boolean | null;
  updated_at: string | null;
  slug?: string | null;
  previewHtml?: string | null;
};

export function ProjectGallery({
  projects,
  loading,
  onCreate,
  creating,
  query,
}: {
  projects: GalleryProject[];
  loading: boolean;
  onCreate: () => void;
  creating: boolean;
  query: string;
}) {
  const filtered = query.trim()
    ? projects.filter((p) => p.title.toLowerCase().includes(query.trim().toLowerCase()))
    : projects;

  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-[22px] font-semibold" style={{ color: V.text }}>
            Recent projects
          </h2>
          <p className="text-[12.5px]" style={{ color: V.faint }}>
            {loading ? "Loading…" : `${filtered.length} ${filtered.length === 1 ? "project" : "projects"}`}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-52 animate-pulse rounded-2xl"
              style={{ background: V.panel, border: `1px solid ${V.border}` }}
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState onCreate={onCreate} creating={creating} hasQuery={!!query.trim()} />
      ) : (
        <motion.div initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {filtered.map((p, i) => (
              <ProjectCard key={p.id} project={p} index={i} />
            ))}
          </AnimatePresence>
        </motion.div>
      )}
    </section>
  );
}

function ProjectCard({ project, index }: { project: GalleryProject; index: number }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ ...spring, delay: Math.min(index * 0.04, 0.3) }}
    >
      <Link
        to="/workspace/$projectId"
        params={{ projectId: project.id }}
        className="group relative block overflow-hidden rounded-xl bg-card shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
        style={{ background: V.panel, border: `1px solid ${V.border}` }}
      >
        <div className="relative aspect-[16/10] overflow-hidden border-b bg-muted" style={{ borderColor: V.border }}>
          {project.previewHtml ? (
            <iframe
              title={`${project.title} preview`}
              srcDoc={project.previewHtml}
              sandbox=""
              tabIndex={-1}
              className="pointer-events-none h-[800px] w-[1280px] origin-top-left scale-[0.245] border-0 sm:scale-[0.27]"
            />
          ) : (
            <div className="grid h-full place-items-center bg-primary/5 text-primary">
              <Sparkles className="h-7 w-7" />
            </div>
          )}
        </div>

        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate text-[14.5px] font-semibold" style={{ color: V.text }}>
              {project.title}
            </h3>
            <ExternalLink
              className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-0 transition group-hover:opacity-100"
              style={{ color: V.faint }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between border-t pt-3" style={{ borderColor: V.border }}>
            <span className="text-[11px]" style={{ color: V.faint }}>
              Edited {timeAgo(project.updated_at)}
            </span>
            <span className="text-[11px] font-medium transition group-hover:translate-x-0.5" style={{ color: V.indigo }}>
              Open →
            </span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

function EmptyState({ onCreate, creating, hasQuery }: { onCreate: () => void; creating: boolean; hasQuery: boolean }) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-xl bg-card px-6 py-16 text-center"
      style={{ background: V.panel, border: `1px dashed ${V.borderStrong}` }}
    >
      <span className="grid h-14 w-14 place-items-center rounded-2xl" style={{ background: V.panelStrong, color: V.cyan }}>
        <FolderPlus className="h-6 w-6" />
      </span>
      <p className="mt-4 text-[15px] font-semibold" style={{ color: V.text }}>
        {hasQuery ? "No matching projects" : "No projects yet"}
      </p>
      <p className="mt-1 max-w-xs text-[13px]" style={{ color: V.muted }}>
        {hasQuery ? "Try a different search term." : "Describe an idea above and Warp will build your first project in seconds."}
      </p>
      {!hasQuery && (
        <button
          type="button"
          onClick={onCreate}
          disabled={creating}
          className="mt-5 flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-semibold text-black transition hover:-translate-y-0.5 disabled:opacity-60"
          style={{ background: "#fff" }}
        >
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          Start building
        </button>
      )}
    </div>
  );
}
