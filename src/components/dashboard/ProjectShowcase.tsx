import { motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, FolderOpen, Radio } from "lucide-react";
import { projectTitle, relativeTime, safePreview } from "@/lib/safe-preview";
import { rise, stagger } from "./studio-motion";

export type StudioProject = {
  id: string;
  name: string | null;
  slug: string | null;
  status: string | null;
  published: boolean | null;
  updated_at: string | null;
  prompt: string | null;
  preview_html: string | null;
};

export type ProjectShowcaseProps = {
  projects: StudioProject[];
  loading: boolean;
};

const VISIBLE = 9;

/** Your galaxies: a cinematic grid of live project thumbnails. */
export function ProjectShowcase({ projects, loading }: ProjectShowcaseProps) {
  const recent = projects.slice(0, VISIBLE);

  return (
    <motion.section
      className="w-full"
      variants={stagger(0, 0.08)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.12 }}
      aria-labelledby="showcase-heading"
    >
      <motion.header variants={rise} className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="studio-eyebrow">Your galaxies</p>
          <h2
            id="showcase-heading"
            className="mt-1.5 font-display text-[24px] font-bold tracking-tight text-[#f2f7fa] sm:text-[28px]"
          >
            Recent work
          </h2>
        </div>
        {projects.length > 0 && (
          <Link
            to="/projects"
            className="group inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2 text-[13px] font-medium text-[#9fb0b9] transition-all hover:border-[#22d3ee]/40 hover:text-[#e8f3f7]"
          >
            All projects
            <ArrowUpRight
              className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </Link>
        )}
      </motion.header>

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
          {[0, 1, 2].map((n) => (
            <div key={n} className="glass-tile h-[320px] animate-pulse" />
          ))}
        </div>
      ) : recent.length > 0 ? (
        <motion.div variants={stagger(0.04, 0.07)} className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {recent.map((project) => (
            <motion.div key={project.id} variants={rise}>
              <ShowcaseCard project={project} />
            </motion.div>
          ))}
        </motion.div>
      ) : (
        <motion.div variants={rise}>
          <div className="glass-tile relative flex flex-col items-center overflow-hidden px-6 py-20 text-center">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-48"
              style={{
                background:
                  "radial-gradient(50% 90% at 50% 0%, rgba(34,211,238,0.14), transparent 70%)",
              }}
              aria-hidden="true"
            />
            <FolderOpen className="relative h-10 w-10 text-[#22d3ee]/80" aria-hidden="true" />
            <h3 className="relative mt-5 font-display text-[20px] font-semibold text-[#f2f7fa]">
              Nothing in orbit yet
            </h3>
            <p className="relative mt-2 max-w-sm text-[14px] leading-relaxed text-[#7f939d]">
              Describe something above and Black Whole will plan it, build it, and hand you a live
              URL. Your work collects here.
            </p>
          </div>
        </motion.div>
      )}
    </motion.section>
  );
}

function ShowcaseCard({ project }: { project: StudioProject }) {
  const title = projectTitle(project);

  return (
    <Link
      to="/workspace/$projectId"
      params={{ projectId: project.id }}
      className="glass-tile group flex h-full flex-col overflow-hidden transition-[transform,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-2"
    >
      <div className="relative h-[190px] shrink-0 overflow-hidden border-b border-white/[0.06] bg-[#07090c]">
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
          className="absolute inset-0 transition-opacity duration-500 group-hover:opacity-60"
          style={{
            background:
              "linear-gradient(180deg, rgba(7,9,12,0.1) 0%, rgba(7,9,12,0) 45%, rgba(7,9,12,0.8) 100%)",
          }}
          aria-hidden="true"
        />
        {project.published && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-[rgba(163,230,53,0.3)] bg-black/60 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#bef264] backdrop-blur-md">
            <Radio className="h-2.5 w-2.5" aria-hidden="true" />
            Live
          </span>
        )}
      </div>

      <div className="flex grow flex-col p-5">
        <h3 className="truncate font-display text-[16px] font-semibold text-[#f2f7fa]">{title}</h3>
        <p className="mt-2 line-clamp-2 min-h-[40px] text-[13px] leading-[1.55] text-[#7f939d]">
          {project.prompt || "Start building this project"}
        </p>
        <div className="mt-auto flex items-center justify-between border-t border-white/[0.05] pt-3.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#4d5f68]">
            {relativeTime(project.updated_at)}
          </span>
          <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#6d818b] transition-colors duration-300 group-hover:text-[#22d3ee]">
            Open
            <ArrowUpRight
              className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </span>
        </div>
      </div>
    </Link>
  );
}
