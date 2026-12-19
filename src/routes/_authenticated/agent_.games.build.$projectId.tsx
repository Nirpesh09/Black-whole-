import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { getProject } from "@/lib/projects.functions";
import { pushProjectToGithub } from "@/lib/github.functions";
import { getGameByProjectId } from "@/lib/games.functions";
import { diagValidatedValue } from "@/lib/diag-flag";
import { GameWorkspace } from "@/components/workspace/GameWorkspace";
import type { BuiltSite } from "@/components/workspace/BuildChat";

/**
 * The Game Builder studio — a dedicated agent space where games are made.
 *
 * Game builds used to open inside the normal site workspace
 * (/workspace/$projectId?game=true), which mixed games into the site world:
 * the project switcher there lists website projects, and the URL made games
 * look like ordinary projects. This route is the game world's own workspace:
 * game projects live, build and publish here, and only here.
 *
 * The `_` on the `agent_` segment keeps this page a full-screen sibling of the
 * Game Builder gallery rather than nesting inside it: the gallery renders no
 * <Outlet />, so a nested child would never mount and the URL would keep
 * showing the gallery. The address bar still reads /agent/games/build/<id>.
 */
export const Route = createFileRoute("/_authenticated/agent_/games/build/$projectId")({
  validateSearch: (
    s: Record<string, unknown>,
  ): { fresh?: boolean; template?: string; diag?: boolean } => ({
    fresh: s.fresh === true || s.fresh === "true",
    template: typeof s.template === "string" ? s.template : undefined,
    diag: diagValidatedValue(s.diag),
  }),
  head: () => ({
    meta: [
      { title: "Game Studio — Black Whole" },
      {
        name: "description",
        content: "Watch the Black Whole game agent build your game live — every file, every fix.",
      },
    ],
  }),
  component: GameStudio,
});

function GameStudio() {
  const { projectId } = Route.useParams();
  return <ProjectStudio key={projectId} projectId={projectId} />;
}
function ProjectStudio({ projectId }: { projectId: string }) {
  const { fresh, template: templateId } = Route.useSearch();

  const qc = useQueryClient();

  const projectQ = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject({ data: { id: projectId } }),
  });

  const gameQ = useQuery({
    queryKey: ["game-project", projectId],
    queryFn: () => getGameByProjectId({ data: { projectId } }),
  });

  const pushFn = useServerFn(pushProjectToGithub);
  const [html, setHtml] = useState<string>("");

  // Hydrate the preview from what's already stored for the project.
  useEffect(() => {
    if (projectQ.data?.preview_html) setHtml(projectQ.data.preview_html);
  }, [projectQ.data?.preview_html]);

  // A brand-new game auto-starts from its enriched brief — the plan wizard
  // folded the answers into the prompt before creating the project, so the
  // agent receives the full, detailed game plan and starts building at once.
  const seedPrompt =
    fresh && !templateId && projectQ.data?.prompt && !projectQ.data?.preview_html
      ? projectQ.data.prompt
      : null;

  const onSite = useCallback(
    (site: BuiltSite) => {
      setHtml(site.html);
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["games"] });
      qc.invalidateQueries({ queryKey: ["game-project", projectId] });

      // Keep the linked repository up to date when auto-sync is on.
      const autoSync = !!projectQ.data?.github_sync && !!projectQ.data?.github_repo;
      if (autoSync) {
        const files = site.files.length ? site.files : [{ path: "index.html", content: site.html }];
        pushFn({ data: { projectId, files } })
          .then((r) => toast.success(`Synced to ${r.repo}`))
          .catch(() => toast.error("GitHub auto-sync failed"));
      }
    },
    [qc, projectId, projectQ.data?.github_sync, projectQ.data?.github_repo, pushFn],
  );

  const onVerifiedEdit = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["project-files", projectId] });
    qc.invalidateQueries({ queryKey: ["game-project", projectId] });
    qc.invalidateQueries({ queryKey: ["project", projectId] });
  }, [qc, projectId]);

  if (gameQ.isLoading || projectQ.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#111111]">
        <div className="flex items-center gap-3 text-sm text-zinc-400">
          <span className="h-2 w-2 animate-ping rounded-full bg-violet-400" />
          Opening the game studio…
        </div>
      </div>
    );
  }

  if (gameQ.isError || projectQ.isError || !projectQ.data) {
    return (
      <main className="grid h-dvh place-content-center gap-4 bg-zinc-950 p-6 text-zinc-100">
        <p role="alert">Could not open this game. Check your connection and project access.</p>
        <button
          className="rounded-lg bg-white p-2 text-black"
          onClick={() => {
            void gameQ.refetch();
            void projectQ.refetch();
          }}
        >
          Retry
        </button>
        <a href="/agent/games">Back to games</a>
      </main>
    );
  }
  if (!gameQ.data) return <Navigate to="/workspace/$projectId" params={{ projectId }} replace />;
  return (
    <GameWorkspace
      key={projectId}
      projectId={projectId}
      projectName={projectQ.data?.name ?? (gameQ.data?.title || "Game Project")}
      projectPrompt={projectQ.data?.prompt ?? gameQ.data?.plan?.concept}
      game={gameQ.data ?? null}
      initialPrompt={seedPrompt}
      templateId={templateId}
      html={html || projectQ.data?.preview_html || ""}
      onSite={onSite}
      onVerifiedEdit={onVerifiedEdit}
    />
  );
}
