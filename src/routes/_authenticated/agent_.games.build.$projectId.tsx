import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { getProject } from "@/lib/projects.functions";
import { pushProjectToGithub } from "@/lib/github.functions";
import { getGameByProjectId } from "@/lib/games.functions";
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
  validateSearch: (s: Record<string, unknown>): { fresh?: boolean; template?: string } => ({
    fresh: s.fresh === true || s.fresh === "true",
    template: typeof s.template === "string" ? s.template : undefined,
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
  const { fresh, template: templateId } = Route.useSearch();
  const navigate = useNavigate();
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

  // A game project that somehow isn't linked to a game row is not a game —
  // send it back to the normal workspace instead of guessing.
  const gameReady = gameQ.isSuccess && projectQ.isSuccess;
  useEffect(() => {
    if (gameReady && !gameQ.data) {
      navigate({ to: "/workspace/$projectId", params: { projectId }, replace: true });
    }
  }, [gameReady, gameQ.data, navigate, projectId]);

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
    qc.invalidateQueries({ queryKey: ["project", projectId] });
  }, [qc, projectId]);

  if (gameQ.isError || projectQ.isError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#111111] px-6 text-center text-zinc-100">
        <div role="alert">
          <p>Could not open the game studio. Check your connection and try again.</p>
          <button
            type="button"
            className="mt-4 rounded-full border border-zinc-500 px-4 py-2 hover:bg-zinc-800"
            onClick={() => {
              if (gameQ.isError) void gameQ.refetch();
              if (projectQ.isError) void projectQ.refetch();
            }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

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

  return (
    <GameWorkspace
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
