import { createFileRoute, useNavigate, Link, Navigate, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Code2,
  Crosshair,
  Eye,
  Rocket,
  Github,
  ExternalLink,
  Copy,
  Check,
  AlertTriangle,
  Maximize2,
  Minimize2,
  MessageSquare,
  RotateCcw,
  Columns2,
  ListChecks,
  Users,
  Download,
  Monitor,
  Tablet,
  Smartphone,
  Gamepad2,
  Settings,} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { ShareDialog } from "@/components/workspace/ShareDialog";
import { CosmicLogo } from "@/components/cosmic/cosmic-logo";
import { WarpWordmark } from "@/components/WarpLogo";
import { LiveClock } from "@/components/cosmic/cosmic-background";
import { UserMenu } from "@/components/cosmic/user-menu";
import { MadeWithCosmic } from "@/components/cosmic/made-with-cosmic";
import { BuildChat, type BuiltSite } from "@/components/workspace/BuildChat";
import { injectXray, xrayPromptFor, type XrayEditRequest } from "@/components/workspace/xray";
import {
  injectPreviewErrorBridge,
  mergePreviewError,
  normalizePreviewError,
  PREVIEW_BOOT_MESSAGE,
  PREVIEW_ERROR_MESSAGE,
  type PreviewError,
} from "@/lib/preview-error-bridge";
import { ProjectSwitcher } from "@/components/workspace/ProjectSwitcher";
import { HistoryPanel } from "@/components/workspace/HistoryPanel";
import { GithubDialog } from "@/components/github/GithubDialog";
import { ToolsPanel } from "@/components/workspace/ToolsPanel";
import { ConsolePanel } from "@/components/agent/run/ConsolePanel";
import "@/components/workspace/umber.css";
import { Ember } from "@/components/workspace/Ember";
import { AgentCore } from "@/components/agent/AgentCore";
import { BusyCanvas } from "@/components/agent/run/BusyCanvas";
import type { Activity } from "@/components/agent/activity";
import { PHASE_HUE, PHASE_LABEL } from "@/lib/agent-phase";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getProject, listProjectFiles } from "@/lib/projects.functions";
import { getPreviewUrl } from "@/lib/preview.functions";
import { reportWatcherError } from "@/lib/watcher.functions";
import { pushProjectToGithub } from "@/lib/github.functions";
import { publishProject } from "@/lib/projects.functions";
import { publishSiteFiles } from "@/lib/site-platform.functions";
import { useMe } from "@/hooks/use-me";
import { Button } from "@/components/ui/button";
import { getGameByProjectId } from "@/lib/games.functions";
import { detectOsKind, isOsBuild, type OsKind } from "@/lib/os-mode";
import { diagValidatedValue } from "@/lib/diag-flag";
import { workspaceInitialPane } from "@/lib/site-console-view";
import { OsDeviceFrame, OsFrameToggle } from "@/components/os/OsDeviceFrame";

export const Route = createFileRoute("/_authenticated/workspace/$projectId")({
  validateSearch: (
    s: Record<string, unknown>,
  ): {
    fresh?: boolean;
    template?: string;
    game?: string;
    panel?: "github" | "publish";
    diag?: boolean;
    pane?: "preview";
  } => ({
    fresh: s.fresh === true || s.fresh === "true",
    template: typeof s.template === "string" ? s.template : undefined,
    game: typeof s.game === "string" ? s.game : undefined,
    panel: s.panel === "github" || s.panel === "publish" ? s.panel : undefined,
    // Diagnostic flag (?diag=1): must survive here or TanStack Router
    // strips it on navigation and BuildChat's window.location.search read
    // never sees it — the flag was lost exactly this way on 2026-12-05.
    // Never return `false`: a `false` here makes the router write
    // `diag=false` into the URL when it syncs the validated search, and
    // from then on the flag reads as explicitly off (2026-12-06 Max live
    // test: the workspace URL came back `?fresh=true&diag=false` and no
    // raw error detail was ever recorded). Absent means `undefined` — the
    // key stays out of the URL entirely.
    diag: diagValidatedValue(s.diag),
    pane: workspaceInitialPane(s.pane),
  }),
  // The project is fetched BEFORE the route mounts: opening a project used to
  // mount an empty workspace shell ("Loading…", no preview) while the project
  // query ran, which read as a 2–5s flash. Now the navigation stays on the
  // loading screen (RouteLoadingOverlay, driven by the router's pending state)
  // until the project is in hand, and the workspace mounts with data.
  loader: async ({ params }) => {
    const project = await getProject({ data: { id: params.projectId } });
    if (!project) throw notFound();
    return { project };
  },
  head: () => ({
    meta: [
      { title: "Workspace — Black Whole" },
      {
        name: "description",
        content: "Build, inspect, test, and publish your Black Whole project.",
      },
      { property: "og:title", content: "Workspace — Black Whole" },
      {
        property: "og:description",
        content: "Build, inspect, test, and publish your Black Whole project.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Workspace,
});

function Workspace() {
  const { projectId } = Route.useParams();
  const { fresh, template: templateId, game: gameParam, panel, diag, pane } = Route.useSearch();
  const gameMode = gameParam === "true";
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: me } = useMe();

  const gameQ = useQuery({
    queryKey: ["game-project", projectId],
    queryFn: () => getGameByProjectId({ data: { projectId } }),
  });

  const isGame = gameMode || !!gameQ.data;

  const publishFn = useServerFn(publishProject);
  void publishFn;
  const publishSiteFn = useServerFn(publishSiteFiles);

  const [html, setHtml] = useState<string>("");
  const [codeFiles, setCodeFiles] = useState<{ path: string; content: string }[]>([]);
  const [activeCode, setActiveCode] = useState(0);
  const [view, setView] = useState<"preview" | "code" | "activity">("preview");
  const [activity, setActivity] = useState<Activity | null>(null);
  const [activityParts, setActivityParts] = useState<unknown[]>([]);
  const [mobilePane, setMobilePane] = useState<"chat" | "preview">(pane ?? "chat");
  const [focusMode, setFocusMode] = useState<"split" | "chat" | "preview">(pane ?? "chat");
  const [githubOpen, setGithubOpen] = useState(panel === "github");
  const [previewFull, setPreviewFull] = useState(false);
  const [publishOpen, setPublishOpen] = useState(panel === "publish");
  const [shareOpen, setShareOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [xrayOn, setXrayOn] = useState(false);
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [xrayRequest, setXrayRequest] = useState<{ text: string; nonce: number } | null>(null);
  const previewFrameRef = useRef<HTMLIFrameElement>(null);
  // The preview is served by Node: a signed URL for this project's HTML.
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const split = focusMode === "split";
  const pushFn = useServerFn(pushProjectToGithub);

  // X-Ray: only inject the picking script while the mode is on, so the preview
  // stays byte-identical to the real site otherwise.
  // The error bridge reports the preview's runtime errors back to the chat.
  const previewDoc = useMemo(() => {
    const withBridge = injectPreviewErrorBridge(html);
    return xrayOn ? injectXray(withBridge) : withBridge;
  }, [html, xrayOn]);

  // Errors the CURRENT preview load reported. Each new page load announces
  // itself (boot) and starts a fresh list, so fixed errors never linger.
  const [previewErrors, setPreviewErrors] = useState<PreviewError[]>([]);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const frame = previewFrameRef.current;
      if (!frame || e.source !== frame.contentWindow) return;
      // The preview runs in an opaque-origin sandbox; anything else is not it.
      if (e.origin !== "null") return;
      const d = e.data as { type?: unknown; error?: unknown } | null;
      if (!d || typeof d !== "object") return;
      if (d.type === PREVIEW_BOOT_MESSAGE) {
        setPreviewErrors((current) => (current.length ? [] : current));
        return;
      }
      if (d.type !== PREVIEW_ERROR_MESSAGE) return;
      const err = normalizePreviewError(d.error);
      if (err) setPreviewErrors((current) => mergePreviewError(current, err));
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);
  const dismissPreviewErrors = useCallback(() => setPreviewErrors([]), []);

  // Seeded from the loader, so the workspace mounts with the project already
  // in hand — the query refetches quietly in the background for freshness.
  const loaderData = Route.useLoaderData();
  const projectQ = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject({ data: { id: projectId } }),
    initialData: loaderData.project,
  });

  // The project's real file list, from the server (newest file set in
  // the messages table). The Files panel used to show only a single
  // index.html for background runs: codeFiles was fed solely by the
  // foreground build_website output (onSite), and the project row
  // carries no file list — so files the agent had persisted were
  // invisible while the run was still busy (2026-12-05 Max live test:
  // styles.css/script.js written and tool-done, panel showed only
  // index.html). The onSite path stays as the fast path; this query is
  // the ground truth, refreshed whenever files are touched or the run
  // ends.
  const filesQ = useQuery({
    queryKey: ["project-files", projectId],
    queryFn: () => listProjectFiles({ data: { id: projectId } }),
  });
  useEffect(() => {
    if (filesQ.data?.length) setCodeFiles(filesQ.data);
  }, [filesQ.data]);
  const nativeDraftFiles = (filesQ.data ?? []).filter(
    (file) => "source" in file && file.source === "native-site",
  );
  const nativeDraftHasHome = nativeDraftFiles.some(
    (file) => file.path.replace(/^\/+/, "") === "index.html" && file.content.trim(),
  );
  const canRenderPreview = Boolean(html || (nativeDraftHasHome && previewUrl));
  const canRenderCode = Boolean(html || codeFiles.length || nativeDraftFiles.length);
  const waitingForNativePreview = nativeDraftHasHome && !previewUrl;

  // OS Builder: the project is an OS build when its stored prompt carries
  // the OS marker (the dashboard prepends it). The frame kind comes from
  // the prompt, and the toolbar toggle can override how it is shown.
  const isOs = isOsBuild(projectQ.data?.prompt ?? "");
  const studioRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isOs || isGame) return;
    const pause = () => studioRef.current?.toggleAttribute("data-paused", document.hidden);
    pause();
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, [isOs, isGame]);
  const detectedOsKind = detectOsKind(projectQ.data?.prompt ?? "") ?? "windows";
  const [frameKind, setFrameKind] = useState<OsKind | null>(null);
  const osKind: OsKind = frameKind ?? detectedOsKind;

  // Hydrate the preview from what's already stored for this project.
  useEffect(() => {
    if (projectQ.data?.preview_html) setHtml(projectQ.data.preview_html);
  }, [projectQ.data?.preview_html]);

  // Node-served preview: mint a short-lived signed URL for this project.
  // Re-minted on every HTML change — each new token is a new URL, so the
  // frame reloads and the server serves the freshly written site.
  useEffect(() => {
    let cancelled = false;
    getPreviewUrl({ data: { projectId } })
      .then((u) => {
        if (!cancelled) setPreviewUrl(u);
      })
      .catch(() => {
        // Falls back to the inline srcDoc preview below. Report it: a failed
        // preview-URL mint is otherwise invisible to Watcher.
        void reportWatcherError({
          data: {
            errorType: "preview_fail",
            message: `Could not mint signed preview URL for project ${projectId}; fell back to inline srcDoc preview.`,
            url: typeof window !== "undefined" ? window.location.href : "",
          },
        }).catch(() => {
          /* watcher reporting must never break the workspace */
        });
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, html]);

  // A brand-new project auto-starts from its brief — unless it was created from
  // a template, in which case the agent asks what changes to make first.
  // Derived, not stored in an effect: a discarded first mount used to swallow
  // the brief and leave the agent silent on the very first prompt.
  const seedPrompt =
    fresh && !templateId && projectQ.data?.prompt && !projectQ.data?.preview_html
      ? projectQ.data.prompt
      : null;

  const autoSync = !!projectQ.data?.github_sync && !!projectQ.data?.github_repo;

  const onSite = useCallback(
    (site: BuiltSite) => {
      setHtml(site.html);
      if (site.files.length) setCodeFiles(site.files);
      setActiveCode(0);
      setView("preview");
      setFocusMode("split");
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["game-project", projectId] });

      // Keep the linked repository up to date when auto-sync is on.
      if (autoSync) {
        const files = site.files.length ? site.files : [{ path: "index.html", content: site.html }];
        pushFn({ data: { projectId, files } })
          .then((r) => toast.success(`Synced to ${r.repo}`))
          .catch(() => toast.error("GitHub auto-sync failed"));
      }
    },
    [qc, projectId, autoSync, pushFn],
  );

  const onBusyChange = useCallback((working: boolean) => {
    setBusy(working);
    if (working) {
      setFocusMode("chat");
      setView("preview");
      setMobilePane("chat");
    }
  }, []);

  // The run just ended: files and preview_html were saved while it worked,
  // but this tab only hydrates the preview from the project row at mount —
  // and the chat only pushes build_website outputs into the panel, so a
  // write_file/apply_patch run (or a resumed run) never reached the preview
  // and the tab stayed on "Your live preview will appear here." Refetch the
  // row now; the hydration effect above picks the saved preview up.
  const wasBusyRef = useRef(false);
  useEffect(() => {
    if (wasBusyRef.current && !busy) {
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["project-files", projectId] });
    }
    wasBusyRef.current = busy;
  }, [busy, qc, projectId]);

  const onVerifiedEdit = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["project", projectId] });
    setView("preview");
    setFocusMode("split");
  }, [qc, projectId]);

  // A file was just written mid-run: the database preview_html is already
  // updated (persistFileSet), so refetch the project row and let the
  // hydration effect above pick the saved preview up — the Preview tab
  // used to stay on its loading screen until the run ended, because only
  // build_website outputs and the run-end transition ever refreshed it.
  // Deliberately no view/focus change here: mid-run the user may be
  // reading the chat, and a write must not yank them back to the preview.
  const onFilesSaved = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["project", projectId] });
    qc.invalidateQueries({ queryKey: ["project-files", projectId] });
  }, [qc, projectId]);

  // X-Ray: receive the pick from the sandboxed preview frame.
  useEffect(() => {
    if (!xrayOn) return;
    const onMsg = (e: MessageEvent) => {
      const d = e.data as XrayEditRequest | undefined;
      if (!d || d.type !== "bh-xray" || d.kind !== "edit") return;
      // The frame check must be mandatory, not best-effort: when no preview
      // frame is mounted, e.source has nothing to compare against, and any
      // other window could otherwise inject an edit request into the chat.
      const frame = previewFrameRef.current;
      if (!frame || e.source !== frame.contentWindow) return;
      // The preview runs in an opaque-origin sandbox; anything else is not it.
      if (e.origin !== "null") return;
      setFocusMode("chat");
      setMobilePane("chat");
      setXrayRequest({ text: xrayPromptFor(d), nonce: Date.now() });
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [xrayOn]);

  // Export: download the current site as a single, self-contained index.html.
  const downloadSite = useCallback(() => {
    if (!html) return;
    try {
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "index.html";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success("Downloaded index.html");
    } catch {
      toast.error("Could not download the site.");
    }
  }, [html]);

  const plan = me?.profile?.plan ?? "free";

  // Low-credit warning (soft, non-blocking). The owner is unlimited.
  const buildCredits = me?.credits?.balance ?? null;
  const showUsageWarning = !me?.isOwner && buildCredits !== null && buildCredits <= 2;

  // Games live in their own dedicated agent space (the Game Builder studio)
  // — never inside the normal site workspace. Old links and any game project
  // that lands here are forwarded there.
  if (isGame) {
    return (
      <Navigate
        to="/agent/games/build/$projectId"
        params={{ projectId }}
        search={{ fresh: fresh || undefined, template: templateId, diag: diag || undefined }}
        replace
      />
    );
  }

  return (
    <div
      ref={studioRef}
      data-busy={busy}
      className={`${isOs ? "agent-black workspace-root" : "um-workspace um-shell"} relative flex h-[100dvh] flex-col overflow-hidden bg-background`}
    >
      {isOs && <><div aria-hidden className="fx-aurora" /><LiveClock /></>}
      {/* Top bar — wraps to a second row on phones instead of squeezing
          every control into one line and clipping the ends off-screen. */}
      <header className="relative z-[70] flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-y-1 border-b border-border bg-card px-3 py-1.5 sm:px-4 md:flex-nowrap md:py-0">
        <div className="flex min-w-0 items-center gap-2">
          {gameMode ? (
            <>
              <Link
                to="/agent/games"
                className="flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 transition hover:bg-white/10"
              >
                <Gamepad2 className="h-4 w-4 text-zinc-300" />
                <span className="text-[12px] font-bold tracking-[0.14em] text-zinc-100">
                  GAME BUILDER
                </span>
              </Link>
              <span className="hidden text-muted-foreground sm:inline">/</span>
              <ProjectSwitcher
                projectId={projectId}
                projectName={projectQ.data?.name ?? "Loading…"}
              />
            </>
          ) : (
            <>
              <Link to={isOs ? "/" : "/dashboard"} aria-label={isOs ? "Home" : "Dashboard"} className="shrink-0">
                <WarpWordmark size={28} />
              </Link>
              <span className="hidden text-muted-foreground sm:inline">/</span>
              <ProjectSwitcher
                projectId={projectId}
                projectName={projectQ.data?.name ?? "Loading…"}
              />
            </>
          )}
        </div>
        {!isOs && (
          <nav className="um-layout" aria-label="Workspace layout">
            {([
              ["chat", MessageSquare, "Chat"],
              ["split", Columns2, "Split"],
              ["preview", Eye, "Preview"],
            ] as const).map(([value, Icon, label]) => (
              <button key={value} type="button" aria-pressed={focusMode === value}
                onClick={() => {
                  setFocusMode(value);
                  setPreviewFull(false);
                  if (value === "preview") setView("preview");
                  setMobilePane(value === "preview" ? "preview" : "chat");
                }}>
                <Icon size={15} />{label}
              </button>
            ))}
          </nav>
        )}
        <div className={`${isOs ? "" : "um-actions"} flex min-w-0 shrink items-center gap-1.5 overflow-x-auto no-scrollbar sm:gap-2`}>
          {isOs && <div className="hidden items-center rounded-md border border-border bg-secondary p-0.5 md:flex">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setFocusMode("chat");
                setMobilePane("chat");
                setPreviewFull(false);
              }}
              className={focusMode === "chat" ? "bg-card shadow-sm" : "text-muted-foreground"}
            >
              <MessageSquare className="h-3.5 w-3.5" /> Chat
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setFocusMode("preview");
                setMobilePane("preview");
                setPreviewFull(false);
                setView("preview");
              }}
              className={focusMode === "preview" ? "bg-card shadow-sm" : "text-muted-foreground"}
            >
              <Eye className="h-3.5 w-3.5" /> Preview
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setFocusMode("split");
                setMobilePane("chat");
                setPreviewFull(false);
                setView("preview");
              }}
              aria-label="Reset workspace layout"
              title="Reset workspace layout"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </div>}
          {isOs && busy && (
            <span className="mr-1 hidden items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-mono font-medium text-primary xl:flex">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  background: activity?.phase ? PHASE_HUE[activity.phase.phase] : "#38d9f5",
                  boxShadow: `0 0 8px ${activity?.phase ? PHASE_HUE[activity.phase.phase] : "#38d9f5"}`,
                  animation: "fx-dot 1.2s ease-in-out infinite",
                }}
              />
              <span className="font-medium text-foreground">
                {activity?.phase ? activity.phase.note : "Agent working..."}
              </span>
            </span>
          )}
          {showUsageWarning && (
            <Link
              to="/usage"
              className="hidden items-center gap-1.5 rounded-md border border-warning/20 bg-warning/10 px-2.5 py-1.5 text-xs font-medium text-warning xl:flex"
            >
              <AlertTriangle className="h-3 w-3" />
              Low build credits — {buildCredits} left
            </Link>
          )}
          <HistoryPanel projectId={projectId} onRestored={(h) => setHtml(h)} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShareOpen(true)}
            title="Share this project with your team"
          >
            <Users className="h-4 w-4" />
            <span className="hidden lg:inline">Share</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setGithubOpen(true)}
            title="GitHub"
          >
            <Github className="h-4 w-4" />
            <span className="hidden lg:inline">
              {projectQ.data?.github_repo ? "Synced" : "GitHub"}
            </span>
          </Button>
          <Button type="button" size="sm" aria-label="Publish" title={html ? "Publish" : "Build a preview to publish"} className={isOs ? undefined : "um-primary"} onClick={() => setPublishOpen(true)} disabled={!html}>
            <Rocket className="h-4 w-4" /> <span className="hidden lg:inline">Publish</span>
          </Button>
          <ToolsPanel
            projectId={projectId}
            projectName={projectQ.data?.name}
            onAgentRequest={(text) => setXrayRequest({ text, nonce: Date.now() })}
          />
          <Button asChild variant="outline" size="sm">
            <Link
              to="/workspace/$projectId/settings"
              params={{ projectId }}
              aria-label="Project settings"
            >
              <Settings className="h-4 w-4" />
              <span className="hidden lg:inline">Settings</span>
            </Link>
          </Button>
          <UserMenu />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* One conversation until a verified build opens its preview. */}

        {/* Chat panel */}
        <section
          className={`um-chat w-full min-w-0 flex-col border-r border-border bg-[#0b0e10] pb-14 transition-[width] duration-200 ease-out md:pb-0 ${
            focusMode === "preview" ? "hidden" : "md:flex"
          } ${
            focusMode === "chat" ? "md:w-full" : split ? "md:w-[380px] md:shrink-0" : "md:w-full"
          } ${mobilePane === "chat" ? "flex" : "hidden"}`}
        >
          <BuildChat
            key={projectId}
            projectId={projectId}
            initialPrompt={seedPrompt}
            templateId={templateId}
            xrayRequest={xrayRequest}
            onSite={onSite}
            activityOpen={view === "activity"}
            onBusyChange={onBusyChange}
            onVerifiedEdit={onVerifiedEdit}
            onFilesSaved={onFilesSaved}
            onActivityChange={(next, parts) => {
              setActivity(next);
              if (!isOs) setActivityParts(parts ?? []);
            }}
            previewErrors={previewErrors}
            onDismissPreviewErrors={dismissPreviewErrors}
            isOs={isOs}
            onOpenActivity={(a, p) => {
              setActivity(a);
              setActivityParts(p ?? []);
              setView("activity");
              setFocusMode("split");
              setMobilePane("preview");
            }}
          />
        </section>

        {/* Preview / Code panel */}
        <section
          className={`${isOs ? "" : "um-stage"} relative min-w-0 flex-col bg-transparent pb-14 md:pb-0 ${
            isOs && busy && !previewFull ? "fx-live-border" : ""
          } ${
            previewFull
              ? "fixed inset-0 z-[75] flex w-full"
              : `relative w-full transition-[width] duration-200 ease-out ${
                  focusMode === "chat"
                    ? "md:hidden md:w-0"
                    : focusMode === "preview"
                      ? "md:flex md:w-full"
                      : split
                        ? "md:flex md:flex-1"
                        : "md:hidden md:w-0"
                } ${mobilePane === "preview" ? "flex" : "hidden"}`
          }`}
        >
          <div className={`${isOs ? "fx-toolbar" : "um-toolbar"} flex h-12 shrink-0 items-center justify-between px-3 sm:px-5`}>
            <div className="flex h-full min-w-0 items-center gap-4 overflow-x-auto sm:gap-6">
              <button
                aria-selected={view === "preview"}
                onClick={() => setView("preview")}
                className="workspace-tab flex h-full shrink-0 items-center gap-1.5 px-0"
              >
                <Eye className="h-3.5 w-3.5" /> Preview
              </button>
              <button
                aria-selected={view === "code"}
                onClick={() => setView("code")}
                className="workspace-tab flex h-full shrink-0 items-center gap-1.5 px-0"
              >
                <Code2 className="h-3.5 w-3.5" /> Code
              </button>
              {(activity || !isOs) && (
                <button
                  aria-selected={view === "activity"}
                  onClick={() => setView("activity")}
                  className="workspace-tab flex h-full shrink-0 items-center px-0"
                >
                  Activity
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {html && view === "preview" && (
                <div className="hidden lg:flex items-center gap-1.5 rounded-md border border-white/10 bg-black/40 px-2.5 py-1 font-mono text-[11px] text-muted-foreground shadow-inner">
                  <span className="text-foreground/80 truncate max-w-[200px]">
                    {projectQ.data?.published && projectQ.data.slug ? `${projectQ.data.slug}.blackwhole.online` : "Draft preview"}
                  </span>
                </div>
              )}
              {/* OS preview frame switch — Phone / Desktop. The OS is
                  shown in its device frame, so the generic width buttons
                  are hidden for OS projects. */}
              {canRenderPreview && view === "preview" && isOs && (
                <OsFrameToggle kind={osKind} onChange={setFrameKind} />
              )}
              {canRenderPreview && view === "preview" && !isOs && (
                <div
                  role="group"
                  aria-label="Preview device width"
                  className="hidden items-center rounded-md border border-border bg-secondary p-0.5 sm:flex"
                >
                  {(
                    [
                      { id: "desktop", Icon: Monitor, label: "Desktop width", width: "100%" },
                      { id: "tablet", Icon: Tablet, label: "Tablet width (768px)", width: "768px" },
                      {
                        id: "mobile",
                        Icon: Smartphone,
                        label: "Mobile width (390px)",
                        width: "390px",
                      },
                    ] as const
                  ).map(({ id, Icon, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDevice(id)}
                      aria-pressed={device === id}
                      title={label}
                      className={`flex h-7 w-7 items-center justify-center rounded-[5px] transition-colors ${
                        device === id
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>
              )}
              {html && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={downloadSite}
                  title="Download this site as a single index.html file"
                  className="gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Download</span>
                </Button>
              )}
              {html && (isOs || view === "preview") && (
                <Button
                  type="button"
                  variant={xrayOn ? "default" : "outline"}
                  size="sm"
                  onClick={() => setXrayOn((v) => !v)}
                  aria-pressed={xrayOn}
                  title="X-Ray: point at any element on the preview, tell the AI what to change"
                  className="gap-1.5"
                >
                  <Crosshair className="h-3.5 w-3.5" /> X-Ray
                </Button>
              )}
              {projectQ.data?.published && projectQ.data.slug && (
                <a
                  href={`https://${projectQ.data.slug}.blackwhole.online`}
                  target="_blank"
                  rel="noreferrer"
                  className="hidden items-center gap-1 text-xs text-accent hover:underline sm:flex"
                >
                  {projectQ.data.slug}.blackwhole.online <ExternalLink className="h-3 w-3" />
                </a>
              )}
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                // OS projects open the full-screen OS viewer (/os/$projectId)
                // instead of the plain fullscreen preview — clicking the
                // preview opens the OS in its frame.
                onClick={() =>
                  isOs
                    ? navigate({ to: "/os/$projectId", params: { projectId } })
                    : setPreviewFull((f) => !f)
                }
                aria-label={
                  previewFull ? "Exit full screen" : isOs ? "Open the OS full screen" : "Open full screen"
                }
                title={
                  previewFull ? "Exit full screen" : isOs ? "Open the OS full screen" : "Full screen preview"
                }
              >
                {previewFull ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          <div className="relative min-h-0 flex-1">
            {view === "activity" && activity && (
              <ConsolePanel
                activity={activity}
                workspace={!isOs}
                parts={activityParts}
                onClose={() => setView("preview")}
              />
            )}
            {view === "activity" && !activity && (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                {isOs ? <AgentCore state="idle" size={88} /> : <Ember />}
                <p className="font-display text-sm font-semibold text-foreground">
                  Mission Control is standing by
                </p>
                <p className="max-w-xs text-xs leading-5 text-muted-foreground">
                  Real file reads, edits, checks, and command results will appear here after the
                  agent starts working.
                </p>
              </div>
            )}
            {((view === "preview" && !canRenderPreview) ||
              (view === "code" && !canRenderCode)) && !busy && (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                {isOs ? <AgentCore state="idle" size={72} /> : <Ember />}
                <p className="text-sm">
                  {view === "preview" && waitingForNativePreview
                    ? "Preparing your private draft preview…"
                    : "Your live preview will appear here."}
                </p>
              </div>
            )}
            {busy &&
              ((view === "preview" && !canRenderPreview) ||
                (view === "code" && !canRenderCode)) && (isOs ? <BusyCanvas activity={activity} /> : (
                  <div className="um-wait">
                    <Ember active={focusMode === "preview" || mobilePane === "preview"} />
                    <span>{view === "code" ? "Waiting for saved files" : "Waiting for a verified preview"}</span>
                    <button onClick={() => { setFocusMode("chat"); setMobilePane("chat"); }}>View agent activity</button>
                  </div>
                ))}
            {canRenderPreview && view === "preview" && isOs && (
              <div className="flex h-full w-full items-stretch justify-center overflow-auto bg-secondary/40 p-4 sm:p-6">
                <OsDeviceFrame
                  kind={osKind}
                  title={projectQ.data?.name ?? "My OS"}
                  onOpenFull={() => navigate({ to: "/os/$projectId", params: { projectId } })}
                  className="max-h-full"
                >
                  <iframe
                    ref={previewFrameRef}
                    title="Live preview"
                    src={previewUrl ? (xrayOn ? `${previewUrl}&xray=1` : previewUrl) : undefined}
                    srcDoc={previewUrl ? undefined : previewDoc}
                    sandbox="allow-scripts allow-forms allow-modals"
                    className="h-full w-full border-0 bg-white"
                  />
                </OsDeviceFrame>
              </div>
            )}
            {canRenderPreview && view === "preview" && !isOs && (
              <div
                className={
                  device === "desktop"
                    ? "h-full w-full"
                    : "workspace-scroll flex h-full w-full justify-center overflow-auto bg-secondary/40 py-6"
                }
              >
                <div
                  className={
                    device === "desktop"
                      ? "h-full w-full"
                      : "h-full overflow-hidden rounded-2xl border border-white/10 bg-white shadow-2xl"
                  }
                  style={
                    device === "desktop"
                      ? undefined
                      : { width: device === "mobile" ? 390 : 768, maxWidth: "100%" }
                  }
                >
                  <iframe
                    ref={previewFrameRef}
                    title="Live preview"
                    // Node-served preview: the app's server renders this project's
                    // HTML as a real HTTP response (src). The srcDoc path is only a
                    // fallback while the signed URL is being minted.
                    src={previewUrl ? (xrayOn ? `${previewUrl}&xray=1` : previewUrl) : undefined}
                    srcDoc={previewUrl ? undefined : previewDoc}
                    // No `allow-same-origin` and no `allow-top-navigation`: links and
                    // buttons inside a generated page stay inside the preview frame
                    // and can never navigate the workspace itself.
                    sandbox="allow-scripts allow-forms allow-modals"
                    className="h-full w-full border-0 bg-white"
                  />
                </div>
              </div>
            )}
            {canRenderCode && view === "code" && (
              <div className={`${isOs ? "" : "um-code"} flex h-full min-h-0`}>
                <div className="w-48 shrink-0 overflow-y-auto border-r border-border bg-card p-2 workspace-scroll">
                  <p className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Files
                  </p>
                  {(codeFiles.length ? codeFiles : [{ path: "index.html", content: html }]).map(
                    (f, i) => (
                      <button
                        key={f.path + i}
                        title={f.path}
                        aria-pressed={i === activeCode}
                        onClick={() => setActiveCode(i)}
                        className={`flex w-full items-center gap-1.5 truncate rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                          i === activeCode
                            ? "bg-secondary text-foreground"
                            : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                        }`}
                      >
                        <Code2 className="h-3 w-3 shrink-0" />
                        <span className="truncate">{f.path}</span>
                      </button>
                    ),
                  )}
                </div>
                <pre className="workspace-scroll h-full flex-1 overflow-auto bg-workspace-code p-4 text-xs leading-relaxed">
                  <code className="font-mono text-workspace-code-foreground">
                    {(codeFiles.length ? codeFiles : [{ path: "index.html", content: html }])[
                      Math.min(activeCode, (codeFiles.length || 1) - 1)
                    ]?.content ?? html}
                  </code>
                </pre>
              </div>
            )}
            {html && view === "preview" && <MadeWithCosmic isOwner plan={plan} />}
          </div>
        </section>

        {/* Mobile pane switch */}
        <div className={`${isOs ? "" : "um-mobile"} fixed inset-x-0 bottom-0 z-[60] grid h-14 grid-cols-4 border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom)] md:hidden`}>
          {[
            {
              label: "Chat",
              icon: MessageSquare,
              pane: "chat" as const,
              target: "preview" as const,
            },
            { label: "Preview", icon: Eye, pane: "preview" as const, target: "preview" as const },
            { label: "Code", icon: Code2, pane: "preview" as const, target: "code" as const },
            {
              label: "Activity",
              icon: ListChecks,
              pane: "preview" as const,
              target: "activity" as const,
            },
          ].map((item) => {
            const active =
              item.pane === "chat"
                ? mobilePane === "chat"
                : mobilePane === "preview" && view === item.target;
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                aria-pressed={active}
                type="button"
                onClick={() => {
                  setMobilePane(item.pane);
                  if (!isOs) { setPreviewFull(false); setFocusMode(item.pane); }
                  if (item.pane === "preview") setView(item.target);
                }}
                className={`flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${active ? "text-primary" : "text-muted-foreground"}`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <PublishDialog
        projectId={projectId}
        open={publishOpen}
        onOpenChange={setPublishOpen}
        defaultName={projectQ.data?.name ?? "my-site"}
        existingSlug={projectQ.data?.published ? projectQ.data.slug : null}
        upToDate={
          !!projectQ.data?.published &&
          !!projectQ.data?.published_html &&
          projectQ.data.published_html === projectQ.data.preview_html
        }
        onRepair={(message) => {
          setPublishOpen(false);
          setFocusMode("chat");
          setMobilePane("chat");
          setXrayRequest({ text: `Fix the publishing blockers in this existing project, preserving its design. Inspect the files, create the real missing destination pages or correct links to their intended existing sections, and verify the links again. Do not redirect unrelated links to the homepage or publish automatically. Report: ${message}`, nonce: Date.now() });
        }}
        onPublish={async (name) => {
          // Publish the project's real file tree, not one merged document: the
          // site then has pages, assets and working form endpoints.
          const tree: Record<string, string> = {};
          for (const f of codeFiles) {
            const path = f.path.startsWith("/") ? f.path : `/${f.path}`;
            tree[path] = f.content;
          }
          if (!tree["/index.html"] && html) tree["/index.html"] = html;

          const res = await publishSiteFn({
            data: { projectId, files: tree, useSavedFiles: true, siteName: name, subdomain: name },
          });
          if (!res.ok) {
            const first = res.issues?.[0];
            throw new Error(
              first
                ? `${first.reason} — ${first.target} in ${first.file}. Every link and button must work before a site goes live.`
                : res.error,
            );
          }
          qc.invalidateQueries({ queryKey: ["project", projectId] });
          qc.invalidateQueries({ queryKey: ["projects"] });
          return { slug: res.slug, subdomain: res.subdomain };
        }}
      />

      <ShareDialog
        projectId={projectId}
        projectName={projectQ.data?.name ?? "this project"}
        open={shareOpen}
        onOpenChange={setShareOpen}
      />

      <GithubDialog
        open={githubOpen}
        onOpenChange={setGithubOpen}
        projectId={projectId}
        projectName={projectQ.data?.name ?? "my-site"}
        files={codeFiles.length ? codeFiles : html ? [{ path: "index.html", content: html }] : []}
        linkedRepo={projectQ.data?.github_repo ?? null}
        autoSync={!!projectQ.data?.github_sync}
        onPulled={(h) => {
          setHtml(h);
          setView("preview");
        }}
      />
    </div>
  );
}

function PublishDialog({
  open,
  onOpenChange,
  defaultName,
  existingSlug,
  upToDate,
  onPublish,
  onRepair,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  defaultName: string;
  existingSlug?: string | null;
  upToDate?: boolean;
  onPublish: (name: string) => Promise<{ slug: string; subdomain: string } | null>;
  onRepair: (message: string) => void;
}) {
  // Slice 2: the publish button is always rendered — a published site can
  // be updated, not just visited. The name field keeps the project name
  // (not the slug): renaming must not overwrite the project name with the
  // slug string, and the public address is protected separately in
  // publishProject, so it never moves on republish.
  const [name, setName] = useState(defaultName);
  const [loading, setLoading] = useState(false);
  const [slug, setSlug] = useState<string | null>(existingSlug ?? null);
  // The subdomain the server minted for this site (the SUBDOMAIN claim
  // when one exists, else the slug). It is the published address; the slug
  // is kept only as the "already published" flag and the fallback.
  const [subdomain, setSubdomain] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(defaultName);
      setSlug(existingSlug ?? null);
      setSubdomain(null);
    }
  }, [open, defaultName, existingSlug]);

  const liveUrl = slug ? `https://${subdomain ?? slug}.blackwhole.online` : "";
  const previewSlug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "site";
  // A published slug never changes on republish (see publishProject), so
  // the address shown for a live site is always its existing subdomain —
  // the SUBDOMAIN claim when one was minted, else the slug.
  const shownAddress = slug
    ? `${subdomain ?? slug}.blackwhole.online`
    : `${previewSlug}.blackwhole.online`;

  async function publish() {
    if (!name.trim()) return;
    setLoading(true);
    setPublishError(null);
    try {
      const r = await onPublish(name.trim());
      setSlug(r?.slug ?? null);
      setSubdomain(r?.subdomain ?? null);
      toast.success(slug ? "Live site updated." : "Published! Your site is live.");
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : "Publishing failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto border-border bg-background text-foreground">
        <DialogHeader>
          <DialogTitle className="font-display">Publish your site</DialogTitle>
          <DialogDescription>
            Black Whole serves your site right here, at{" "}
            <span className="text-accent">https://&lt;your-name&gt;.blackwhole.online</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
            {publishError && (
              <div role="alert" className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                <p className="font-semibold">Publishing needs attention</p>
                <p className="break-words text-sm text-muted-foreground">{publishError}</p>
                <Button variant="outline" onClick={() => onRepair(publishError)}>
                  <Code2 /> Fix with agent
                </Button>
              </div>
            )}
            {slug && (
              <div className="rounded-xl border border-accent/30 bg-accent/5 p-4 text-center">
                <p className="text-sm text-muted-foreground">Your site is live at</p>
                <a
                  href={liveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 block break-all font-display text-lg font-semibold text-foreground hover:underline"
                >
                  {liveUrl}
                </a>
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-sm font-medium">Site name</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="my-awesome-site"
              />
              <p className="mt-1.5 text-xs text-muted-foreground">
                {slug ? (
                  <>
                    Public address (unchanged by renaming):{" "}
                    <span className="text-foreground">{shownAddress}</span>
                  </>
                ) : (
                  <>
                    Will be published at{" "}
                    <span className="text-foreground">{shownAddress}</span>
                  </>
                )}
              </p>
            </div>
            <button
              onClick={publish}
              disabled={loading || !name.trim() || (!!slug && !!upToDate)}
              title={slug && upToDate ? "Your live site is already up to date" : undefined}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <Spinner className="h-4 w-4 animate-spin" />
              ) : (
                <Rocket className="h-4 w-4" />
              )}
              {slug ? (upToDate ? "Site is up to date" : "Update live site") : "Publish to Black Whole"}
            </button>
            {slug && (
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(liveUrl);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card py-2.5 text-sm font-medium hover:bg-secondary"
                >
                  {copied ? <Check className="h-4 w-4 text-accent" /> : <Copy className="h-4 w-4" />}
                  {copied ? "Copied" : "Copy link"}
                </button>
                <a
                  href={liveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  <ExternalLink className="h-4 w-4" /> Visit site
                </a>
              </div>
            )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
