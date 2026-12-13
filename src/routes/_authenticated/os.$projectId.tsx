/**
 * Full-screen OS viewer — where a clicked OS preview opens. The OS runs
 * in its device frame (phone for Android, desktop window for Windows),
 * served from the same Node preview as the workspace, so what you see
 * here is exactly what the agent built — live from the project files.
 * Only the project owner can open it (getProject + getPreviewUrl both
 * require the signed-in owner).
 */
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { getProject } from "@/lib/projects.functions";
import { getPreviewUrl } from "@/lib/preview.functions";
import { OsDeviceFrame, OsFrameToggle } from "@/components/os/OsDeviceFrame";
import { detectOsKind, isOsBuild, type OsKind } from "@/lib/os-mode";

export const Route = createFileRoute("/_authenticated/os/$projectId")({
  loader: async ({ params }) => {
    const project = await getProject({ data: { id: params.projectId } });
    if (!project) throw notFound();
    return { project };
  },
  head: () => ({
    meta: [
      { title: "Your OS — Black Whole" },
      {
        name: "description",
        content: "Open your operating system full screen — in its phone or desktop frame.",
      },
      { property: "og:title", content: "Your OS — Black Whole" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OsViewer,
});

function OsViewer() {
  const { projectId } = Route.useParams();
  const loaderData = Route.useLoaderData();
  const projectQ = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject({ data: { id: projectId } }),
    initialData: loaderData.project,
  });
  const project = projectQ.data;
  const prompt = (project?.prompt ?? "") as string;
  const os = isOsBuild(prompt);
  const detectedKind = detectOsKind(prompt) ?? "windows";
  const [frameKind, setFrameKind] = useState<OsKind | null>(null);
  const kind: OsKind = frameKind ?? detectedKind;

  const getPreviewUrlFn = useServerFn(getPreviewUrl);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    getPreviewUrlFn({ data: { projectId } })
      .then((u) => {
        if (!cancelled) setPreviewUrl(u);
      })
      .catch(() => {
        if (!cancelled) setPreviewUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, getPreviewUrlFn, project?.preview_html]);

  const html = (project?.preview_html ?? "") as string;
  const title = (project?.name ?? "My OS") as string;

  return (
    <main className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-3 sm:px-5">
        <Link
          to="/workspace/$projectId"
          params={{ projectId }}
          className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Workspace
        </Link>
        <span className="min-w-0 truncate text-sm font-semibold">{title}</span>
        <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
          {kind === "android" ? "Android OS" : "Windows OS"}
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {os && html && <OsFrameToggle kind={kind} onChange={setFrameKind} />}
          {project?.published && project?.slug && (
            <a
              href={`https://${project.slug}.blackwhole.online`}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1 text-xs text-accent hover:underline sm:flex"
            >
              {project.slug}.blackwhole.online <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </span>
      </header>

      <div className="flex min-h-0 flex-1 items-stretch justify-center overflow-auto bg-secondary/40 p-4 sm:p-6">
        {!os ? (
          <div className="flex max-w-md flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm font-semibold">This project is not an OS build.</p>
            <p className="text-sm leading-6 text-muted-foreground">
              The full-screen OS viewer is for projects built with the OS option in the prompt
              bar. Open the workspace to keep building this project, or start a new one with OS
              selected.
            </p>
            <Link
              to="/workspace/$projectId"
              params={{ projectId }}
              className="bg-foreground px-4 py-2 text-sm font-medium text-background transition-colors hover:bg-foreground/85"
            >
              Open workspace
            </Link>
          </div>
        ) : !html ? (
          <div className="flex max-w-md flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm font-semibold">Your OS hasn&rsquo;t been built yet.</p>
            <p className="text-sm leading-6 text-muted-foreground">
              The agent is still working, or the build hasn&rsquo;t started. Open the workspace
              and send the prompt to build your OS.
            </p>
            <Link
              to="/workspace/$projectId"
              params={{ projectId }}
              className="bg-foreground px-4 py-2 text-sm font-medium text-background transition-colors hover:bg-foreground/85"
            >
              Open workspace
            </Link>
          </div>
        ) : (
          <OsDeviceFrame kind={kind} title={title} className="max-h-full">
            <iframe
              title={title}
              src={previewUrl ?? undefined}
              srcDoc={previewUrl ? undefined : html}
              sandbox="allow-scripts allow-forms allow-modals"
              className="h-full w-full border-0 bg-white"
            />
          </OsDeviceFrame>
        )}
      </div>
    </main>
  );
}
