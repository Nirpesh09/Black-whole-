import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ExternalLink, FolderPlus, Globe2, Loader2, Sparkles } from "lucide-react";
import { V, spring, timeAgo } from "./v0-theme";

export type GalleryProject = {
  id: string;
  title: string;
  description: string | null;
  published: boolean | null;
  updated_at: string | null;
  slug?: string | null;
};

const GRADIENTS = [
  "linear-gradient(135deg,#6366f1,#22d3ee)",
  "linear-gradient(135deg,#8b5cf6,#ec4899)",
  "linear-gradient(135deg,#22d3ee,#34d399)",
  "linear-gradient(135deg,#f59e0b,#fb7185)",
  "linear-gradient(135deg,#6366f1,#8b5cf6)",
  "linear-gradient(135deg,#0ea5e9,#6366f1)",
];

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
          <h2 className="text-[17px] font-semibold tracking-[-0.02em]" style={{ color: V.text }}>
            Your projects
          </h2>
          <p className="text-[12.5px]" style={{ color: V.faint }}>
            {loading ? "Loading…" : `${filtered.length} ${filtered.length === 1 ? "project" : "projects"}`}
          </p>
        </div>
        <Link
          to="/showcase"
          className="flex items-center gap-1.5 text-[13px] font-medium transition hover:gap-2.5"
          style={{ color: V.muted }}
        >
          Browse showcase <ArrowRight className="h-3.5 w-3.5" />
        </Link>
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
        <motion.div initial="hidden" animate="show" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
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
  const gradient = GRADIENTS[index % GRADIENTS.length];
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
        className="group relative block overflow-hidden rounded-2xl transition hover:-translate-y-1"
        style={{ background: V.panel, border: `1px solid ${V.border}` }}
      >
        {/* preview */}
        <div className="relative h-32 overflow-hidden" style={{ background: gradient }}>
          <div
            className="absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                "radial-gradient(rgba(255,255,255,0.5) 1px, transparent 1px)",
              backgroundSize: "16px 16px",
            }}
          />
          <div className="absolute left-3 top-3 flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-white/40" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
          </div>
          <motion.div
            className="absolute inset-0"
            style={{ background: "linear-gradient(120deg, transparent 30%, rgba(255,255,255,0.25) 50%, transparent 70%)" }}
            initial={{ x: "-100%" }}
            whileHover={{ x: "100%" }}
            transition={{ duration: 0.8 }}
          />
          <span
            className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider backdrop-blur"
            style={{
              background: "rgba(0,0,0,0.35)",
              color: "#fff",
            }}
          >
            {project.published ? (
              <>
                <Globe2 className="h-3 w-3" /> Live
              </>
            ) : (
              <>
                <Sparkles className="h-3 w-3" /> Draft
              </>
            )}
          </span>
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
          <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-[12.5px] leading-5" style={{ color: V.muted }}>
            {project.description || "No description yet — open to keep building."}
          </p>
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
      className="flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center"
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
