import React, { useMemo, useState, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { motion, useMotionValue, useSpring, useReducedMotion, useMotionTemplate } from "framer-motion";
import {
  ArrowUpRight,
  ExternalLink,
  MoreVertical,
  Radio,
  Sparkles,
  Layers,
  Globe,
  Clock,
  Plus,
} from "lucide-react";
import { projectTitle, relativeTime, safePreview } from "@/lib/safe-preview";
import { AnimatedButton } from "./AnimatedButton";
import { STUDIO_EASE, stagger, rise } from "./motion";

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

export interface ProjectShelfProps {
  projects: StudioProject[];
  loading: boolean;
  onNewProject?: () => void;
}

type FilterId = "all" | "apps" | "published";

export function ProjectShelf({ projects, loading, onNewProject }: ProjectShelfProps) {
  const [filter, setFilter] = useState<FilterId>("all");
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      all: projects.length,
      apps: projects.length,
      published: projects.filter((p) => p.published).length,
    }),
    [projects]
  );

  const filtered = useMemo(() => {
    if (filter === "published") return projects.filter((p) => p.published);
    return projects;
  }, [projects, filter]);

  const filters: { id: FilterId; label: string; count?: number }[] = [
    { id: "all", label: "All Projects", count: counts.all },
    { id: "apps", label: "Apps", count: counts.apps },
    { id: "published", label: "Published Sites", count: counts.published },
  ];

  return (
    <section className="w-full" aria-labelledby="shelf-heading">
      {/* Shelf Header */}
      <div className="mb-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-600" />
            <h2 id="shelf-heading" className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Your Applications
            </h2>
          </div>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Workspaces you have created, iterated on, and deployed.
          </p>
        </div>

        {/* Filter Pills with animated background slider */}
        <div className="flex items-center p-1 rounded-full bg-slate-100/90 border border-slate-200/70">
          {filters.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                aria-pressed={active}
                className="relative px-3.5 py-1 text-xs font-semibold rounded-full transition-colors duration-200 outline-none focus-visible:ring-1 focus-visible:ring-indigo-500 cursor-pointer"
              >
                {active && (
                  <motion.div
                    layoutId="project-filter-pill"
                    className="absolute inset-0 rounded-full bg-white shadow-[0_1px_4px_rgba(15,23,42,0.1)] border border-slate-200/80"
                    initial={{ scale: 0.95 }}
                    animate={{ scale: [0.95, 1.02, 1] }}
                    transition={{ type: "spring", stiffness: 450, damping: 30 }}
                  />
                )}
                <span
                  className={`relative z-10 flex items-center gap-1.5 ${
                    active ? "text-slate-900 font-bold" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {f.label}
                  {f.count !== undefined && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                        active
                          ? "bg-slate-100 text-slate-700"
                          : "bg-slate-200/60 text-slate-500"
                      }`}
                    >
                      {f.count}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid Content */}
      {loading ? (
        <ProjectShelfSkeletons />
      ) : filtered.length > 0 ? (
        <motion.div
          variants={{
            hidden: {},
            show: {
              transition: {
                staggerChildren: 0.1,
              },
            },
          }}
          initial="hidden"
          animate="show"
          className="grid gap-6 sm:grid-cols-2"
        >
          {filtered.map((project) => (
            <motion.div 
              key={project.id} 
              variants={{
                hidden: { opacity: 0, y: 20, rotateX: 8 },
                show: { opacity: 1, y: 0, rotateX: 0, transition: { duration: 0.5, ease: STUDIO_EASE } },
              }}
              style={{ perspective: 1000 }}
            >
              <ProjectCard
                project={project}
                menuOpen={activeMenuId === project.id}
                onToggleMenu={() =>
                  setActiveMenuId((current) => (current === project.id ? null : project.id))
                }
              />
            </motion.div>
          ))}
        </motion.div>
      ) : (
        <EmptyProjectsIllustration filter={filter} onNewProject={onNewProject} />
      )}
    </section>
  );
}

/** Individual 3D Interactive Project Card */
function ProjectCard({
  project,
  menuOpen,
  onToggleMenu,
}: {
  project: StudioProject;
  menuOpen: boolean;
  onToggleMenu: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const title = projectTitle(project);
  const liveUrl = project.slug ? `https://${project.slug}.blackwhole.online` : null;

  // 3D Tilt motion values
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const [isHovered, setIsHovered] = useState(false);

  const springConfig = { stiffness: 350, damping: 25 };
  const rotateX = useSpring(useMotionValue(0), springConfig);
  const rotateY = useSpring(useMotionValue(0), springConfig);
  const iframeTranslateX = useSpring(useMotionValue(0), springConfig);

  const background = useMotionTemplate`radial-gradient(400px circle at ${mouseX}px ${mouseY}px, rgba(99,102,241,0.08), transparent 70%)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduceMotion) return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    mouseX.set(px);
    mouseY.set(py);

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const rotX = -((py - centerY) / centerY) * 5;
    const rotY = ((px - centerX) / centerX) * 5;

    rotateX.set(rotX);
    rotateY.set(rotY);
    
    // Parallax logic: shift right when mouse left, shift left when mouse right
    const parX = -((px - centerX) / centerX) * 8;
    iframeTranslateX.set(parX);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    rotateX.set(0);
    rotateY.set(0);
    iframeTranslateX.set(0);
  };

  const handleMouseEnter = () => {
    setIsHovered(true);
  };

  return (
    <motion.div
      ref={cardRef}
      style={{
        perspective: 1000,
        rotateX: reduceMotion ? 0 : rotateX,
        rotateY: reduceMotion ? 0 : rotateY,
        transformStyle: "preserve-3d",
      }}
      whileHover={reduceMotion ? undefined : { y: -6 }}
      whileTap={reduceMotion ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.35, ease: STUDIO_EASE }}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="group relative rounded-3xl border border-slate-200/90 bg-white p-2 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.05)] transition-shadow duration-300 hover:border-slate-300 hover:shadow-[0_20px_45px_-12px_rgba(15,23,42,0.12)]"
    >
      {/* Dynamic Cursor Spotlight Radial Highlight */}
      {!reduceMotion && isHovered && (
        <motion.div
          className="pointer-events-none absolute -inset-px rounded-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"
          style={{ background }}
          aria-hidden="true"
        />
      )}

      {/* Live Preview Screen Thumbnail */}
      <Link
        to="/workspace/$projectId"
        params={{ projectId: project.id }}
        aria-label={`Open workspace for ${title}`}
        className="block relative h-[190px] w-full overflow-hidden rounded-2xl border border-slate-100 bg-slate-900 shadow-inner"
      >
        <motion.iframe
          title={`${title} live snapshot`}
          srcDoc={safePreview(project.preview_html)}
          sandbox=""
          loading="lazy"
          tabIndex={-1}
          aria-hidden="true"
          style={{ x: reduceMotion ? 0 : iframeTranslateX }}
          className="pointer-events-none absolute left-0 top-0 h-[400%] w-[200%] origin-top-left scale-50 border-0 transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[0.53]"
        />

        {/* Ambient Overlay Vignette */}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent opacity-60 transition-opacity duration-300 group-hover:opacity-40"
          aria-hidden="true"
        />

        {/* Status Indicators */}
        <div className="absolute top-3 left-3 flex items-center gap-2">
          {project.published ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-950/80 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300 backdrop-blur-md shadow-sm">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <motion.span 
                  className="absolute inline-flex h-full w-full rounded-full shadow-[0_0_12px_rgba(16,185,129,0.4)]"
                  animate={{ opacity: [0.2, 0.6, 0.2] }}
                  transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              Live
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-700/60 bg-slate-900/80 px-2 py-0.5 text-[11px] font-medium text-slate-300 backdrop-blur-md">
              Draft
            </span>
          )}
        </div>

        {/* Hover open badge in bottom right */}
        <div className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-slate-900 shadow-md backdrop-blur-md">
            <span>Workspace</span>
            <ArrowUpRight className="h-3 w-3" />
          </span>
        </div>
      </Link>

      {/* Card Metadata & Actions */}
      <div className="flex items-center justify-between px-3.5 py-3">
        <Link
          to="/workspace/$projectId"
          params={{ projectId: project.id }}
          className="min-w-0 grow pr-3 group/link"
        >
          <h3 className="truncate font-display text-[15px] font-bold text-slate-900 transition-colors group-hover/link:text-indigo-600">
            {title}
          </h3>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
            <Clock className="h-3 w-3 text-slate-400" />
            <span>Updated {relativeTime(project.updated_at)}</span>
          </div>
        </Link>

        {/* Context Menu Button */}
        <div className="relative">
          <AnimatedButton
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={(e) => {
              e.preventDefault();
              onToggleMenu();
            }}
            aria-label="Project actions"
            aria-expanded={menuOpen}
            className="text-slate-400 hover:text-slate-800"
          >
            <MoreVertical className="h-4 w-4" />
          </AnimatedButton>

          {/* Dropdown Menu */}
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.15, ease: STUDIO_EASE }}
              className="absolute right-0 top-full mt-1.5 z-30 w-44 rounded-2xl border border-slate-200 bg-white p-1 shadow-xl ring-1 ring-slate-900/5"
              role="menu"
            >
              <Link
                to="/workspace/$projectId"
                params={{ projectId: project.id }}
                role="menuitem"
                onClick={onToggleMenu}
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-indigo-600 transition-colors"
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                Open Workspace
              </Link>
              {liveUrl && (
                <a
                  href={liveUrl}
                  target="_blank"
                  rel="noreferrer"
                  role="menuitem"
                  onClick={onToggleMenu}
                  className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-indigo-600 transition-colors"
                >
                  <Globe className="h-3.5 w-3.5" />
                  View Live Site
                </a>
              )}
            </motion.div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

/** Animated Skeleton Placeholders */
function ProjectShelfSkeletons() {
  return (
    <motion.div 
      className="grid gap-6 sm:grid-cols-2"
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: 0.15 } }
      }}
    >
      {[1, 2, 3, 4].map((i) => (
        <motion.div
          key={i}
          variants={{
            hidden: { opacity: 0, y: 10 },
            show: { opacity: 1, y: 0, transition: { duration: 0.4 } }
          }}
          className="rounded-3xl border border-slate-200/70 bg-white p-2 shadow-sm"
        >
          <div className="relative h-[190px] w-full overflow-hidden rounded-2xl bg-slate-50">
            <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-blue-100/50 to-transparent" />
          </div>
          <div className="p-3.5 space-y-2">
            <div className="h-4 w-1/2 rounded bg-slate-100 animate-pulse" />
            <div className="h-3 w-1/4 rounded bg-slate-100 animate-pulse" />
          </div>
        </motion.div>
      ))}
    </motion.div>
  );
}

/** High-Craft Animated Empty State Illustration */
function EmptyProjectsIllustration({
  filter,
  onNewProject,
}: {
  filter: FilterId;
  onNewProject?: () => void;
}) {
  const reduceMotion = useReducedMotion();

  // Tiny sparkle particles positions
  const sparkles = [
    { cx: 20, cy: 30, r: 1, delay: "0s" },
    { cx: 90, cy: 20, r: 1.5, delay: "1s" },
    { cx: 100, cy: 80, r: 1, delay: "0.5s" },
    { cx: 30, cy: 90, r: 1.5, delay: "1.5s" },
    { cx: 10, cy: 60, r: 1, delay: "2s" },
  ];

  return (
    <motion.div
      variants={rise}
      initial="hidden"
      animate="show"
      className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/80 p-8 sm:p-14 text-center shadow-[0_4px_24px_-4px_rgba(15,23,42,0.04)] backdrop-blur-md"
    >
      {/* Background ambient radial highlight */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="h-64 w-64 rounded-full bg-indigo-50/60 blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto max-w-md flex flex-col items-center">
        {/* Animated Satellite / Blueprint SVG */}
        <motion.div
          animate={
            reduceMotion
              ? undefined
              : {
                  y: [0, -6, 0],
                  rotate: [0, 1.5, -1.5, 0],
                  scale: [1, 1.02, 1],
                }
          }
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          className="relative mb-6 h-28 w-28 flex items-center justify-center"
        >
          <svg className="w-full h-full overflow-visible" viewBox="0 0 120 120" fill="none">
            {/* Concentric orbital blueprint lines */}
            <circle
              cx="60"
              cy="60"
              r="52"
              stroke="#e2e8f0"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              className="animate-[spin_40s_linear_infinite]"
            />
            <circle
              cx="60"
              cy="60"
              r="38"
              stroke="#cbd5e1"
              strokeWidth="1"
            />
            <circle
              cx="60"
              cy="60"
              r="24"
              fill="#eef2ff"
              stroke="#6366f1"
              strokeWidth="2"
            />

            {/* Orbiting Satellite Dot with trailing effect */}
            {[0, 1, 2, 3].map((i) => (
              <circle 
                key={i} 
                cx="60" 
                cy="8" 
                r={4 - i * 0.8} 
                fill="#6366f1" 
                opacity={1 - i * 0.25}
              >
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  from="0 60 60"
                  to="360 60 60"
                  dur="12s"
                  begin={`${-i * 0.1}s`}
                  repeatCount="indefinite"
                />
              </circle>
            ))}

            {/* Tiny sparkle particles around the illustration */}
            {!reduceMotion && sparkles.map((sparkle, idx) => (
              <circle
                key={`sparkle-${idx}`}
                cx={sparkle.cx}
                cy={sparkle.cy}
                r={sparkle.r}
                fill="#818cf8"
                className="animate-pulse"
                style={{ animationDelay: sparkle.delay, animationDuration: '3s' }}
              />
            ))}

            {/* Core Icon */}
            <g transform="translate(48, 48)">
              <rect width="24" height="24" rx="6" fill="#6366f1" />
              <path
                d="M8 12h8M12 8v8"
                stroke="white"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          </svg>
        </motion.div>

        <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          {filter === "published"
            ? "No published sites yet"
            : "Your galaxy is waiting for its first spark"}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          {filter === "published"
            ? "Once you deploy an application, its live production URL will appear here."
            : "Type your vision into the prompt composer above. Black Whole plans the architecture, writes production code, and spins up a live preview."}
        </p>

        {onNewProject && (
          <div className="mt-6">
            <AnimatedButton
              type="button"
              variant="accent"
              size="md"
              onClick={onNewProject}
              icon={<Plus className="h-4 w-4" />}
            >
              Start Building Now
            </AnimatedButton>
          </div>
        )}
      </div>
    </motion.div>
  );
}
