import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createProject, listProjects } from "@/lib/projects.functions";
import type { WebsiteTemplate } from "@/lib/website-templates/catalog";
import { IconRail } from "@/components/dashboard-shell/IconRail";
import { DashboardAvatar } from "@/components/dashboard-shell/DashboardAvatar";
import { SitesView } from "@/components/dashboard-shell/SitesView";

export const Route = createFileRoute("/_authenticated/projects")({
  head: () => ({
    meta: [
      { title: "Sites — Black Whole" },
      { name: "description", content: "Start a site from a template or from scratch." },
      { property: "og:title", content: "Sites — Black Whole" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SitesPage,
});

/**
 * Freebuff-style Sites view: the icon rail stays (sidebar hidden, like
 * Freebuff), then the template grid. Every card starts a real project
 * through the existing createProject flow and opens its workspace.
 */
function SitesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [startingId, setStartingId] = useState<string | null>(null);

  const listFn = useServerFn(listProjects);
  const makeProject = useServerFn(createProject);

  const {
    data: projects = [],
    isError,
    refetch,
  } = useQuery({
    queryKey: ["projects"],
    staleTime: 15000,
    queryFn: () => listFn(),
  });

  const primeProjectCaches = (project: { id: string }) => {
    queryClient.setQueryData(["projects"], (old: unknown) => {
      const list = Array.isArray(old) ? old : [];
      if (list.some((p) => (p as { id?: string })?.id === project.id)) return old;
      return [project, ...list];
    });
  };

  const start = async (id: string, prompt: string, templateId?: string) => {
    if (startingId !== null) return;
    setStartingId(id);
    try {
      const project = (await makeProject({ data: { prompt } })) as { id: string };
      primeProjectCaches(project);
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        search: { fresh: true, ...(templateId ? { template: templateId } : {}) },
      });
    } catch (err) {
      setStartingId(null);
      toast.error(
        err instanceof Error && err.message
          ? `Could not start your site: ${err.message}`
          : "Could not start your site. Please try again.",
      );
    }
  };

  const startScratch = () =>
    start("scratch", "Create a new blank website project with a clean homepage I can build on.");

  const useTemplate = (t: WebsiteTemplate) => start(t.id, t.prompt, t.id);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#08090d] text-white">
      <IconRail avatar={<DashboardAvatar />} />
      <main className="min-w-0 flex-1 overflow-y-auto">
        {isError && (
          <div className="p-4" role="alert">
            Couldn’t load your projects.{" "}
            <button type="button" className="underline" onClick={() => void refetch()}>
              Try again
            </button>
          </div>
        )}
        <SitesView
          projects={projects as never}
          startingId={startingId}
          onStartScratch={startScratch}
          onUseTemplate={useTemplate}
          onCreate={startScratch}
        />
      </main>
    </div>
  );
}
