import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowUpRight, Ellipsis, Radio } from "lucide-react";
import { projectTitle, relativeTime, safePreview } from "@/lib/safe-preview";
import { EASE, rise, stagger } from "./studio-motion";

export type { StudioProject } from "./ProjectShowcase";

export type AppShelfProps = {
  projects: import("./ProjectShowcase").StudioProject[];
  loading: boolean;
};

type FilterId = "all" | "apps" | "published";

/** Your apps, the Emergent way: quiet filter pills above a two-up shelf of real thumbnails. */
export function AppShelf({ projects, loading }: AppShelfProps) {
  const [filter, setFilter] = useState<FilterId>("all");
  const [menuFor, setMenuFor] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      all: projects.length,
      apps: projects.length,
      published: projects.filter((p) => p.published).length,
    }),
    [projects],
  );

  const filtered = useMemo(() => {
    if (filter === "published") return projects.filter((p) => p.published);
    return projects;
  }, [projects, filter]);

  const filters: { id: FilterId; label: string }[] = [
    { id: "all", label: `All (${counts.all})` },
    { id: "apps", label: "Apps" },
    { id: "published", label: "Published" },
  ];

  return (
    <motion.section
      className="w-full"
      variants={stagger(0, 0.08)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.1 }}
      aria-labelledby="your-apps-heading"
    >
      <motion.div variants={rise} className="mb-6 flex flex-wrap items-center justify-center gap-1.5">
        {filters.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={active}
              className={
                active
                  ? "rounded-full bg-[#e9f1f4] px-4 py-1.5 text-[12.5px] font-semibold text-[#0a0c10] transition-colors duration-200"
                  : "rounded-full border border-white/[0.08] px-4 py-1.5 text-[12.5px] font-medium text-[#7f939d] transition-all duration-200 hover:border-white/[0.18] hover:text-[#d5e4ea]"
              }
            >
              {f.label}
            </button>
          );
        })}
      </motion.div>

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2" aria-hidden="true">
          {[0, 1, 2, 3].map((n) => (
            <div key={n} className="h-[220px] animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.02]" />
          ))}
        </div>
      ) : filtered.length > 0 ? (
        <motion.div variants={stagger(0.04, 0.07)} className="grid gap-5 sm:grid-cols-2">
          {filtered.slice(0, 8).map((project) => (
            <motion.div key={project.id} variants={rise} className="relative">
              <AppCard project={project} menuOpen={menuFor === project.id} onMenuToggle={() => setMenuFor((id) => (id === project.id ? null : project.id))} />
            </motion.div>
          ))}
        </motion.div>
      ) : (
        <motion.div variants={rise} className="rounded-2xl border border-white/[0.06] bg-white/[0.015] px-6 py-16 text-center">
          <h3 className="font-display text-[19px] font-semibold text-[#f2f7fa]">Nothing here yet</h3>
          <p className="mx-auto mt-2 max-w-sm text-[13.5px] leading-relaxed text-[#7f939d]">
            Describe something above and Black Whole will build it. Your apps collect here.
          </p>
        </motion.div>
      )}
    </motion.section>
  );
}

function AppCard({
  project,
  menuOpen,
  onMenuToggle,
}: {
  project: import("./ProjectShowcase").StudioProject;
  menuOpen: boolean;
  onMenuToggle: () => void;
}) {
  const title = projectTitle(project);
  const liveUrl = project.slug ? `https://${project.slug}.blackwhole.online` : null;

  return (
    <div className="group relative rounded-2xl border border-white/[0.06] bg-white/[0.015] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:border-white/[0.13]">
      <Link
        to="/workspace/$projectId"
        params={{ projectId: project.id }}
        className="block overflow-hidden rounded-t-2xl"
        aria-label={`Open ${title}`}
      >
        <div className="relative h-[168px] overflow-hidden border-b border-white/[0.06] bg-[#07090c]">
          <iframe
            title={`${title} preview`}
            srcDoc={safePreview(project.preview_html)}
            sandbox=""
            loading="lazy"
            tabIndex={-1}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 h-[400%] w-[200%] origin-top-left scale-50 border-0 transition-transform duration-700 group-hover:scale-[0.53]"
          />
          <div
            className="absolute inset-0 transition-opacity duration-500 group-hover:opacity-70"
            style={{
              background:
                "linear-gradient(180deg, rgba(7,9,12,0.08) 0%, rgba(7,9,12,0) 45%, rgba(7,9,12,0.75) 100%)",
            }}
            aria-hidden="true"
          />
          {project.published && (
            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-[rgba(163,230,53,0.3)] bg-black/60 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#bef264] backdrop-blur-md">
              <Radio className="h-2.5 w-2.5" aria-hidden="true" />
              Live
            </span>
          )}
        </div>
      </Link>

      <div className="flex items-center gap-3 px-4 py-3.5">
        <Link
          to="/workspace/$projectId"
          params={{ projectId: project.id }}
          className="min-w-0 grow"
        >
          <h3 className="truncate text-[14.5px] font-semibold text-[#eef4f7]">{title}</h3>
          <p className="mt-0.5 text-[12px] text-[#66787f]">
            {relativeTime(project.updated_at)}
          </p>
        </Link>

        <button
          type="button"
          aria-label="More options"
          aria-expanded={menuOpen}
          onClick={(e) => {
            e.preventDefault();
            onMenuToggle();
          }}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#66787f] transition-colors duration-200 hover:bg-white/[0.06] hover:text-[#d5e4ea]"
        >
          <Ellipsis className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {menuOpen && (
        <motion.div
          initial={{ opacity: 0, y: -4, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.18, ease: EASE }}
          className="absolute right-3 top-[calc(100%-6px)] z-20 w-48 overflow-hidden rounded-xl border border-[rgba(145,213,225,0.14)] bg-[#0d1216] py-1.5 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.8)]"
          role="menu"
        >
          <Link
            to="/workspace/$projectId"
            params={{ projectId: project.id }}
            role="menuitem"
            className="flex items-center gap-2.5 px-4 py-2 text-[13px] text-[#c6d3da] transition-colors hover:bg-white/[0.05] hover:text-white"
            onClick={() => onMenuToggle()}
          >
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            Open workspace
          </Link>
          {liveUrl && (
            <a
              href={liveUrl}
              target="_blank"
              rel="noreferrer"
              role="menuitem"
              className="flex items-center gap-2.5 px-4 py-2 text-[13px] text-[#c6d3da] transition-colors hover:bg-white/[0.05] hover:text-white"
              onClick={() => onMenuToggle()}
            >
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              View live site
            </a>
          )}
        </motion.div>
      )}
    </div>
  );
}
