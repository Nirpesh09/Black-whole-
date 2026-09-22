import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { createProject, listProjects } from "@/lib/projects.functions";
import { useMe } from "@/hooks/use-me";
import { DashBackground } from "@/components/dashboard/dash-background";
import { DashTopbar } from "@/components/dashboard/dash-topbar";
import { RuixenMoonChat } from "@/components/dashboard/ruixen-moon-chat";
import { ProjectGallery, type GalleryProject } from "@/components/dashboard/project-gallery";
import { useDashTheme } from "@/components/dashboard/use-dash-theme";
import { V } from "@/components/dashboard/v0-theme";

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
  const { theme, toggle } = useDashTheme();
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

  const gallery: GalleryProject[] = useMemo(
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
    <div
      className="dash-root relative min-h-screen"
      data-theme={theme}
      style={{ background: V.bg, color: V.text }}
    >
      <DashBackground />

      <div className="relative min-h-screen">
        <main className="min-w-0">
          <DashTopbar
            balance={me?.credits?.balance ?? 0}
            search={search}
            onSearch={setSearch}
            theme={theme}
            onToggleTheme={toggle}
          />

          <div className="mx-auto max-w-6xl px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
            <RuixenMoonChat
              creating={creating}
              onSubmit={startProject}
            />
            <div className="mt-16 border-t border-[var(--d-border)] pt-10 sm:mt-20 sm:pt-12">
              <ProjectGallery
                projects={gallery}
                loading={projectsQuery.isLoading}
                onCreate={() => startProject()}
                creating={creating}
                query={search}
              />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
