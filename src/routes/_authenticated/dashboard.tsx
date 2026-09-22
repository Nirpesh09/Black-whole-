import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bot, Search, Zap } from "lucide-react";
import { createProject, listProjects } from "@/lib/projects.functions";
import { useMe } from "@/hooks/use-me";
import { WarpWordmark } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { StudioPrompt } from "@/components/dashboard/StudioPrompt";
import { RecentProjects, type RecentProject } from "@/components/dashboard/RecentProjects";
import { InvitesPanel } from "@/components/dashboard/InvitesPanel";
import { Button } from "@/components/ui/button";
import { AdStrip } from "@/components/ads/AdStrip";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Warp AI" },
      {
        name: "description",
        content: "Start a Warp build and continue your most recent AI-generated projects.",
      },
      { property: "og:title", content: "Dashboard — Warp AI" },
      { property: "og:description", content: "Start a Warp build and continue your most recent AI-generated projects." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Dashboard,
});

type Project = {
  id: string;
  name: string | null;
  slug: string | null;
  status: string | null;
  published: boolean | null;
  updated_at: string | null;
  prompt: string | null;
  preview_html: string | null;
};

function projectTitle(project: Project) {
  return project.name && project.name !== "New Project"
    ? project.name
    : project.prompt?.split(/\s+/).slice(0, 5).join(" ") || "Untitled project";
}

function Dashboard() {
  const navigate = useNavigate();
  const { data: me } = useMe();
  const fetchProjects = useServerFn(listProjects);
  const makeProject = useServerFn(createProject);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);

  const projectsQuery = useQuery({
    queryKey: ["dashboard-projects"],
    queryFn: async () => (await fetchProjects()) as Project[],
    staleTime: 20_000,
  });
  const projects = projectsQuery.data ?? [];

  const gallery: RecentProject[] = useMemo(
    () =>
      projects.map((p) => ({
        id: p.id,
        title: projectTitle(p),
        description: p.prompt,
        published: p.published,
        updated_at: p.updated_at,
        slug: p.slug,
        previewHtml: p.preview_html,
      })),
    [projects],
  );

  async function startProject(prompt = "New project") {
    if (creating) return;
    setCreating(true);
    try {
      const project = (await makeProject({ data: { prompt } })) as { id: string };
      // `fresh` tells the workspace this prompt has not been run yet, so the
      // agent starts on it immediately instead of showing a silent bubble.
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        search: { fresh: prompt !== "New project" },
      });
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="workspace-root min-h-screen bg-workspace-canvas text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-8">
          <Link to="/" aria-label="Warp home"><WarpWordmark /></Link>
          <span className="hidden h-5 w-px bg-border sm:block" />
          <span className="hidden text-sm font-medium text-muted-foreground sm:block">Studio</span>
          <div className="relative ml-auto hidden w-full max-w-xs sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects" className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring" />
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/agent"><Bot className="h-4 w-4" /><span className="hidden sm:inline">Superagent</span></Link>
          </Button>
          {me?.profile?.plan === "pro" && (
            <Button asChild variant="ghost" size="sm">
              <Link to="/usage"><Zap className="h-4 w-4 text-warning" />{me?.credits?.balance ?? 0}</Link>
            </Button>
          )}
          <UserMenu showCredits={false} />
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-16 sm:px-8">
        <StudioPrompt creating={creating} onSubmit={startProject} />
        <AdStrip slot="4419920733" placement="inline" className="mt-8 rounded-xl border" />
        <div className="mt-10"><InvitesPanel /></div>
        <RecentProjects projects={gallery} loading={projectsQuery.isLoading} onCreate={() => startProject()} creating={creating} query={search} />
      </main>
    </div>
  );
}
