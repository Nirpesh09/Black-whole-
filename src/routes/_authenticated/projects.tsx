import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { ArrowLeft, Plus, Search } from "lucide-react";
import { listProjects } from "@/lib/projects.functions";
import { WarpWordmark } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/projects")({
  head: () => ({ meta: [
    { title: "Projects — Black Hole" },
    { name: "description", content: "Browse and continue your Black Hole projects." },
    { property: "og:title", content: "Projects — Black Hole" },
    { property: "og:description", content: "Browse and continue your Black Hole projects." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: ProjectsPage,
});

type Project = { id: string; name: string | null; status: string | null; published: boolean | null; updated_at: string | null; prompt: string | null; preview_html: string | null };

function projectTitle(project: Project) {
  return project.name && project.name !== "New Project" ? project.name : project.prompt?.split(/\s+/).slice(0, 5).join(" ") || "Untitled project";
}

function safePreview(html?: string | null) {
  return (html ?? "<style>body{background:#080808}</style>")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+\s*=\s*(["'])[^"']*\1/gi, "");
}

function ProjectsPage() {
  const fetchProjects = useServerFn(listProjects);
  const [search, setSearch] = useState("");
  const query = useQuery({ queryKey: ["dashboard-projects"], queryFn: async () => await fetchProjects() as Project[], staleTime: 20_000 });
  const visible = useMemo(() => (query.data ?? []).filter((project) => {
    const needle = search.trim().toLowerCase();
    return !needle || projectTitle(project).toLowerCase().includes(needle) || project.prompt?.toLowerCase().includes(needle);
  }), [query.data, search]);

  return (
    <div className="workspace-root min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-8">
          <Link to="/" aria-label="Black Hole home"><WarpWordmark /></Link>
          <div className="ml-auto"><UserMenu showCredits={false} /></div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <Button asChild variant="ghost" size="sm" className="mb-5 -ml-3 text-muted-foreground"><Link to="/dashboard"><ArrowLeft /> Studio</Link></Button>
            <p className="text-xs font-semibold uppercase text-primary">Your work</p>
            <h1 className="mt-2 font-display text-4xl font-bold">Projects</h1>
          </div>
          <Button asChild><Link to="/dashboard"><Plus /> New project</Link></Button>
        </div>
        <div className="relative mt-8 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects" className="h-11 w-full rounded-md border border-input bg-card pl-10 pr-3 text-sm outline-none focus:border-primary" />
        </div>
        {query.isLoading ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0,1,2].map((n) => <div key={n} className="h-64 animate-pulse rounded-md bg-card" />)}</div>
        ) : visible.length ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{visible.map((project) => (
            <Link key={project.id} to="/workspace/$projectId" params={{ projectId: project.id }} className="studio-panel group overflow-hidden rounded-md transition hover:-translate-y-1 hover:border-primary/40">
              <div className="h-40 overflow-hidden border-b border-border bg-background"><iframe title={`${projectTitle(project)} preview`} srcDoc={safePreview(project.preview_html)} sandbox="" className="pointer-events-none h-[320px] w-[200%] origin-top-left scale-50 bg-card" /></div>
              <div className="p-4"><div className="flex items-center justify-between gap-3"><h2 className="truncate font-display font-semibold">{projectTitle(project)}</h2>{project.published && <span className="rounded-full bg-primary/10 px-2 py-1 text-[9px] font-bold uppercase text-primary">Live</span>}</div><p className="mt-2 line-clamp-2 text-xs leading-5 text-muted-foreground">{project.prompt || "Start building this project"}</p><p className="mt-4 text-[10px] uppercase text-muted-foreground">{project.updated_at ? new Date(project.updated_at).toLocaleDateString() : "Draft"}</p></div>
            </Link>
          ))}</div>
        ) : <div className="studio-panel mt-8 rounded-md py-20 text-center"><p className="font-display text-lg font-semibold">No matching projects</p><p className="mt-2 text-sm text-muted-foreground">Start a new project or clear your search.</p></div>}
      </main>
    </div>
  );
}