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

export type RecentProjectsProps = {
  projects: StudioProject[];
  loading: boolean;
};

const VISIBLE = 6;

export function RecentProjects({ projects, loading }: RecentProjectsProps) {
  const recent = projects.slice(0, VISIBLE);

  return (
    <motion.section
      className="w-full"
      variants={stagger(0, 0.08)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.12 }}
      aria-labelledby="studio-recent-heading"
    >
      <motion.header variants={rise} className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="studio-eyebrow">Continuity</p>
          <h2
            id="studio-recent-heading"
            className="mt-1.5 font-display text-[26px] font-bold tracking-tight text-[#f2f7fa] sm:text-[30px]"
          >
            Recent work
          </h2>
        </div>
        {projects.length > 0 && (
          <Link
            to="/projects"
            className="group inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[rgba(145,213,225,0.14)] px-3.5 py-2 text-[13px] font-medium text-[#9db0bb] transition-all hover:border-[rgba(56,217,245,0.4)] hover:text-[#e8f3f7]"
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
        <div className="studio-rail" aria-hidden="true">
          {[0, 1, 2].map((n) => (
            <div
              key={n}
              className="studio-panel h-[268px] w-[300px] shrink-0 animate-pulse sm:w-[340px]"
            />
          ))}
        </div>
      ) : recent.length > 0 ? (
        <motion.div
          variants={stagger(0.04, 0.07)}
          className="studio-rail -mx-4 px-4 pb-2 sm:-mx-6 sm:px-6"
        >
          {recent.map((project) => (
            <motion.div
              key={project.id}
              variants={rise}
              className="w-[300px] shrink-0 sm:w-[340px]"
            >
              <ProjectCard project={project} />
            </motion.div>
          ))}
        </motion.div>
      ) : (
        <motion.div variants={rise}>
          <div className="studio-panel flex flex-col items-center px-6 py-16 text-center">
            <div className="relative">
              <div
                className="absolute inset-0 -z-10 blur-2xl"
                style={{
                  background: "radial-gradient(circle, rgba(56,217,245,0.22), transparent 70%)",
                }}
                aria-hidden="true"
              />
              <FolderOpen className="h-9 w-9 text-[#38d9f5]/70" aria-hidden="true" />
            </div>
            <h3 className="mt-5 font-display text-[19px] font-semibold text-[#f2f7fa]">
              Nothing in orbit yet
            </h3>
            <p className="mt-2 max-w-sm text-[14px] leading-relaxed text-[#7f939d]">
              Describe something above and Black Hole will plan it, build it, and hand you a live
              URL. Your work collects here.
            </p>
          </div>
        </motion.div>
      )}
    </motion.section>
  );
}

function ProjectCard({ project }: { project: StudioProject }) {
  const title = projectTitle(project);

  return (
    <Link
      to="/workspace/$projectId"
      params={{ projectId: project.id }}
      className="studio-panel studio-sheen group block h-full overflow-hidden transition-[transform,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:border-[rgba(56,217,245,0.36)] hover:shadow-[0_36px_80px_-34px_rgba(0,0,0,0.95),0_0_46px_-14px_rgba(56,217,245,0.4)] focus-visible:-translate-y-1.5"
    >
      {/* Live thumbnail of the generated site, rendered inert. */}
      <div className="relative h-[164px] overflow-hidden border-b border-[rgba(145,213,225,0.12)] bg-[#080b0e]">
        <iframe
          title={`${title} preview`}
          srcDoc={safePreview(project.preview_html)}
          sandbox=""
          loading="lazy"
          tabIndex={-1}
          aria-hidden="true"
          /* Rendered at 2x the frame and scaled back down, so the thumbnail
             fills the card exactly at any card width instead of shearing. */
          className="pointer-events-none absolute left-0 top-0 h-[400%] w-[200%] origin-top-left scale-50 border-0"
        />
        {/* Legibility scrim + a hairline of light at the seam. */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(8,11,14,0.1) 0%, rgba(8,11,14,0) 45%, rgba(8,11,14,0.75) 100%)",
          }}
        />
        {project.published && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-[rgba(217,255,181,0.28)] bg-black/55 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#d9ffb5] backdrop-blur-md">
            <Radio className="h-2.5 w-2.5" aria-hidden="true" />
            Live
          </span>
        )}
      </div>

      <div className="p-5">
        <h3 className="truncate font-display text-[16px] font-semibold text-[#f2f7fa]">{title}</h3>
        <p className="mt-2 line-clamp-2 min-h-[38px] text-[13px] leading-[1.55] text-[#7f939d]">
          {project.prompt || "Start building this project"}
        </p>
        <div className="mt-4 flex items-center justify-between border-t border-[rgba(145,213,225,0.09)] pt-3">
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#5d707a]">
            {relativeTime(project.updated_at)}
          </span>
          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#6d818b] transition-colors duration-300 group-hover:text-[#38d9f5]">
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
