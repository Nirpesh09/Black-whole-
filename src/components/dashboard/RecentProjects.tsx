import { Link } from "@tanstack/react-router";
import { ArrowUpRight, FolderPlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export type RecentProject = {
  id: string;
  title: string;
  description: string | null;
  updated_at: string | null;
  previewHtml?: string | null;
};

function timeAgo(iso: string | null) {
  if (!iso) return "Just now";
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}

export function RecentProjects({ projects, loading, creating, query, onCreate }: {
  projects: RecentProject[];
  loading: boolean;
  creating: boolean;
  query: string;
  onCreate: () => void;
}) {
  const shown = projects.filter((project) => project.title.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 6);
  return (
    <section className="mt-20 border-t border-border pt-8 sm:mt-24">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Workspace</p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-foreground">Recent projects</h2>
        </div>
        <Button variant="outline" size="sm" onClick={onCreate} disabled={creating}>
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderPlus className="h-4 w-4" />} New project
        </Button>
      </div>
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="aspect-[4/3] animate-pulse rounded-lg border border-border bg-card" />)}</div>
      ) : shown.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((project) => (
            <Link key={project.id} to="/workspace/$projectId" params={{ projectId: project.id }} className="group overflow-hidden rounded-lg border border-border bg-card transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg">
              <div className="relative aspect-[16/10] overflow-hidden border-b border-border bg-muted">
                {project.previewHtml ? <iframe title={`${project.title} preview`} srcDoc={project.previewHtml} sandbox="allow-scripts" tabIndex={-1} className="pointer-events-none absolute left-0 top-0 h-[800px] w-[1280px] origin-top-left scale-[0.255] border-0 bg-background" /> : <div className="grid h-full place-items-center text-sm text-muted-foreground">Ready to build</div>}
              </div>
              <div className="p-4">
                <div className="flex items-start gap-3"><h3 className="min-w-0 flex-1 truncate font-semibold text-foreground">{project.title}</h3><ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:text-primary" /></div>
                <p className="mt-1 line-clamp-2 min-h-10 text-xs leading-5 text-muted-foreground">{project.description || "Continue building this project."}</p>
                <p className="mt-3 text-[11px] text-muted-foreground">Edited {timeAgo(project.updated_at)}</p>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">{query.trim() ? "No matching projects." : "Your first project will appear here."}</div>
      )}
    </section>
  );
}