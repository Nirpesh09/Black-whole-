import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Ellipsis, FolderKanban, Star, Pencil, Copy, ExternalLink } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { safePreview, projectTitle, relativeTime } from "@/lib/safe-preview";
import { renameProject } from "@/lib/projects.functions";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useQuietEffects } from "@/components/global/useQuietEffects";
import type { SidebarProject } from "./DashboardSidebar";

type CardProject = SidebarProject & {
  preview_html?: string | null;
  published?: boolean | null;
  slug?: string | null;
};
function ProjectCard({
  project,
  starred,
  onStar,
}: {
  project: CardProject;
  starred: boolean;
  onStar: () => void;
}) {
  const quiet = useQuietEffects();
  const name = projectTitle(project);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const rename = useServerFn(renameProject);
  const cache = useQueryClient();
  async function saveName(value: string) {
    if (!value.trim() || pending) return;
    setPending(true);
    try {
      await rename({ data: { projectId: project.id, name: value.trim() } });
      await Promise.all(
        ["projects", "projects-page"].map((key) => cache.invalidateQueries({ queryKey: [key] })),
      );
      setOpen(false);
      toast.success("Project renamed");
    } catch {
      toast.error("Could not rename the project. Please try again.");
    } finally {
      setPending(false);
    }
  }
  const preview = useMemo(
    () =>
      project.preview_html
        ? "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data: https:; style-src 'unsafe-inline'; base-uri 'none'\">" +
          safePreview(project.preview_html)
        : null,
    [project.preview_html],
  );
  return (
    <article
      className="bwd-card"
      onPointerMove={(e) => {
        if (quiet || e.pointerType !== "mouse" || open) return;
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.transform =
          "perspective(800px) rotateX(" +
          (0.5 - (e.clientY - r.top) / r.height) * 6 +
          "deg) rotateY(" +
          ((e.clientX - r.left) / r.width - 0.5) * 7 +
          "deg) translateY(-3px)";
      }}
      onPointerLeave={(e) => (e.currentTarget.style.transform = "")}
    >
      <Link to="/workspace/$projectId" params={{ projectId: project.id }}>
        <div className="bwd-thumb">
          {preview ? (
            <iframe
              sandbox=""
              loading="lazy"
              tabIndex={-1}
              aria-hidden="true"
              title={name + " preview"}
              referrerPolicy="no-referrer"
              srcDoc={preview}
            />
          ) : (
            <span>{name.slice(0, 1).toUpperCase()}</span>
          )}
        </div>
        <div className="bwd-meta">
          <strong className="truncate">{name}</strong>
          <small>
            <i data-live={!!project.published} />
            {project.published ? "Published" : "Draft"}
            {project.updated_at && " · " + relativeTime(project.updated_at)}
          </small>
        </div>
      </Link>
      <Popover
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          setEditing(false);
        }}
      >
        <PopoverTrigger asChild>
          <button type="button" aria-label={"Options for " + name}>
            <Ellipsis />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" collisionPadding={12} className="bw-studio bwd-menu">
          {editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveName(String(new FormData(e.currentTarget).get("name") ?? ""));
              }}
            >
              <input
                autoFocus
                aria-label="Project name"
                name="name"
                maxLength={60}
                required
                defaultValue={name}
              />
              <button disabled={pending} type="submit">
                {pending ? "Saving…" : "Save name"}
              </button>
            </form>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  onStar();
                  setOpen(false);
                }}
              >
                <Star />
                {starred ? "Unstar" : "Star in this browser"}
              </button>
              <button type="button" onClick={() => setEditing(true)}>
                <Pencil />
                Rename
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      window.location.origin + "/workspace/" + project.id,
                    );
                    toast.success("Workspace link copied");
                  } catch {
                    toast.error("Could not copy link");
                  }
                  setOpen(false);
                }}
              >
                <Copy />
                Copy workspace link
              </button>
              {project.published && project.slug && /^[a-z0-9-]+$/i.test(project.slug) && (
                <a
                  href={"https://" + project.slug + ".blackwhole.online"}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink />
                  Open published site
                </a>
              )}
            </>
          )}
        </PopoverContent>
      </Popover>
    </article>
  );
}
export function RecentProjects({
  projects,
  starred,
  onStar,
  loading,
  error,
  focus,
}: {
  projects: CardProject[];
  starred: string[];
  onStar: (id: string) => void;
  loading: boolean;
  error: boolean;
  focus: () => void;
}) {
  return (
    <section className="bwd-section" aria-label="Recent projects">
      <div className="bwd-section-head">
        <h2>Recent projects</h2>
        {!loading && !error && projects.length > 0 && (
          <span className="bwd-published" aria-live="polite">
            {projects.length} total · {projects.filter((project) => project.published).length}{" "}
            published
          </span>
        )}
        <Link to="/projects">
          View all <ArrowRight />
        </Link>
      </div>
      {projects.length ? (
        <div className="bwd-grid">
          {projects.slice(0, 3).map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              starred={starred.includes(p.id)}
              onStar={() => onStar(p.id)}
            />
          ))}
        </div>
      ) : (
        <div className="bwd-empty">
          <FolderKanban />
          {loading ? (
            "Loading projects…"
          ) : error ? (
            "Could not load projects."
          ) : (
            <button type="button" onClick={focus}>
              Start your first project
            </button>
          )}
        </div>
      )}
    </section>
  );
}
