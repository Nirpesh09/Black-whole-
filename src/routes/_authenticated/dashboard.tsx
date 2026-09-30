import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { ArrowUp, FolderOpen, Paperclip } from "lucide-react";
import { createProject } from "@/lib/projects.functions";
import { WarpWordmark } from "@/components/WarpLogo";
import { UserMenu } from "@/components/cosmic/user-menu";
import SingularityHorizon from "@/components/cosmic/SingularityHorizon";
import { ModelPicker, useModelChoice } from "@/components/agent/ModelPicker";
import { useBuildPreferences } from "@/hooks/use-build-preferences";
import { Button } from "@/components/ui/button";
import { StudioOnboarding } from "@/components/dashboard/StudioOnboarding";
import { useMe } from "@/hooks/use-me";
import { takePendingPrompt } from "@/lib/pending-prompt";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Studio — Black Hole" },
      {
        name: "description",
        content: "Describe what you want to build in the Black Hole AI studio.",
      },
      { property: "og:title", content: "Studio — Black Hole" },
      {
        property: "og:description",
        content: "Describe what you want to build in the Black Hole AI studio.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const navigate = useNavigate();
  const makeProject = useServerFn(createProject);
  const [prompt, setPrompt] = useState("");
  const [creating, setCreating] = useState(false);
  const { modelId, choose } = useModelChoice();
  const { mode, setMode, reasoning, setReasoning } = useBuildPreferences();
  const { data: me } = useMe();

  // Pick up a brief typed on the public homepage before sign-in. Runs once and
  // only into an empty composer, so it can never overwrite what the user has
  // already started typing here.
  useEffect(() => {
    const pending = takePendingPrompt();
    if (!pending) return;
    setPrompt((current) => (current.trim() ? current : pending));
  }, []);

  async function startProject() {
    const text = prompt.trim();
    if (!text || creating) return;
    setCreating(true);
    try {
      const project = (await makeProject({ data: { prompt: text } })) as { id: string };
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        search: { fresh: true },
      });
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="workspace-root relative min-h-[100dvh] overflow-hidden bg-background text-foreground">
      <div className="absolute inset-0">
        <SingularityHorizon height="100%" particles={6500} hud={false} />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_12%,color-mix(in_oklab,var(--background)_35%,transparent)_52%,var(--background)_100%)]" />
      <header className="absolute inset-x-0 top-0 z-30 border-b border-border bg-background/45 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-8">
          <Link to="/" aria-label="Black Hole home">
            <WarpWordmark />
          </Link>
          <Button asChild variant="ghost" size="sm" className="ml-auto hidden sm:inline-flex">
            <Link to="/projects">
              <FolderOpen /> Projects
            </Link>
          </Button>
          <UserMenu showCredits={false} />
        </div>
      </header>

      <main className="relative z-10 flex min-h-[100dvh] items-center justify-center px-4 pb-8 pt-20">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void startProject();
          }}
          className="studio-glass w-full max-w-3xl rounded-md p-2"
        >
          <label htmlFor="studio-prompt" className="sr-only">
            Describe what you want to build
          </label>
          <textarea
            id="studio-prompt"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Ask Black Hole to build anything…"
            rows={5}
            className="min-h-36 w-full resize-none bg-transparent px-4 pt-4 text-base leading-7 text-foreground outline-none placeholder:text-muted-foreground sm:text-lg"
            autoFocus
          />
          <div className="flex flex-wrap items-center gap-2 border-t border-border p-2">
            <Button type="button" variant="ghost" size="sm" aria-label="Attach file">
              <Paperclip /> <span className="hidden sm:inline">Attach</span>
            </Button>
            <div className="flex rounded-md border border-border bg-background/50 p-1">
              {(["build", "plan"] as const).map((item) => (
                <Button
                  key={item}
                  type="button"
                  size="sm"
                  variant={mode === item ? "default" : "ghost"}
                  onClick={() => setMode(item)}
                  className="capitalize"
                >
                  {item}
                </Button>
              ))}
            </div>
            <select
              aria-label="Reasoning level"
              value={reasoning}
              onChange={(event) => setReasoning(event.target.value as typeof reasoning)}
              className="h-9 rounded-md border border-border bg-background/70 px-3 text-xs font-semibold text-foreground outline-none"
            >
              <option value="standard">Standard</option>
              <option value="deep">Deep</option>
              <option value="expert">Expert</option>
            </select>
            <ModelPicker value={modelId} onChange={choose} />
            <Button
              type="submit"
              size="icon"
              disabled={!prompt.trim() || creating}
              aria-label="Start building"
              className="ml-auto"
            >
              <ArrowUp />
            </Button>
          </div>
        </form>
      </main>
      <StudioOnboarding userId={me?.userId ?? null} />
    </div>
  );
}
