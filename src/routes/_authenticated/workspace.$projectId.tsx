import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Code2,
  Eye,
  Loader2,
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
  Terminal,
  ListChecks,
  Users,
} from "lucide-react";
import { ShareDialog } from "@/components/workspace/ShareDialog";
import { CosmicWordmark, CosmicLogo } from "@/components/cosmic/cosmic-logo";
import { LiveClock } from "@/components/cosmic/cosmic-background";
import { UserMenu } from "@/components/cosmic/user-menu";
import { MadeWithCosmic } from "@/components/cosmic/made-with-cosmic";
import { BuildChat, type BuiltSite } from "@/components/workspace/BuildChat";
import { ProjectSwitcher } from "@/components/workspace/ProjectSwitcher";
import { VercelPublish } from "@/components/workspace/VercelPublish";
import { HistoryPanel } from "@/components/workspace/HistoryPanel";
import { GithubDialog } from "@/components/github/GithubDialog";
import { ActivityPanel } from "@/components/agent/ActivityPanel";
import { PlanPanel } from "@/components/agent/PlanPanel";
import type { AgentPlan } from "@/components/agent/PlanCard";
import type { Activity } from "@/components/agent/activity";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getProject } from "@/lib/projects.functions";
import { pushProjectToGithub } from "@/lib/github.functions";
import { publishProject } from "@/lib/projects.functions";
import { useMe } from "@/hooks/use-me";
import { ProjectTerminal } from "@/components/workspace/ProjectTerminal";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/workspace/$projectId")({
  validateSearch: (s: Record<string, unknown>): { fresh?: boolean } => ({
    fresh: s.fresh === true || s.fresh === "true",
  }),
  head: () => ({
    meta: [
      { title: "Workspace — Warp" },
      { name: "description", content: "Build, inspect, test, and publish your Warp project." },
      { property: "og:title", content: "Workspace — Warp" },
      { property: "og:description", content: "Build, inspect, test, and publish your Warp project." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Workspace,
});

function Workspace() {
  const { projectId } = Route.useParams();
  const { fresh } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: me } = useMe();

  const publishFn = useServerFn(publishProject);

  const [html, setHtml] = useState<string>("");
  const [codeFiles, setCodeFiles] = useState<{ path: string; content: string }[]>([]);
  const [activeCode, setActiveCode] = useState(0);
  const [view, setView] = useState<"preview" | "code" | "activity" | "plan" | "terminal">("preview");
  const [agentPlan, setAgentPlan] = useState<AgentPlan | null>(null);
  const approvePlanRef = useRef<(() => void) | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [mobilePane, setMobilePane] = useState<"chat" | "preview">("chat");
  const [focusMode, setFocusMode] = useState<"split" | "chat" | "preview">("split");
  const [githubOpen, setGithubOpen] = useState(false);
  const [previewFull, setPreviewFull] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // The selected studio layout keeps the conversation rail and work canvas
  // stable from the first prompt, including before a preview exists.
  const split = true;
  const seededRef = useRef(false);
  const pushFn = useServerFn(pushProjectToGithub);

  const projectQ = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject({ data: { id: projectId } }),
  });


  // Hydrate the preview from what's already stored for this project.
  useEffect(() => {
    if (projectQ.data?.preview_html) setHtml(projectQ.data.preview_html);
  }, [projectQ.data?.preview_html]);

  // A brand-new project auto-starts from its brief. Derived, not stored in an
  // effect: a discarded first mount used to swallow the brief and leave the
  // agent silent on the very first prompt.
  const seedPrompt =
    fresh && projectQ.data?.prompt && !projectQ.data?.preview_html
      ? projectQ.data.prompt
      : null;

  const autoSync = !!projectQ.data?.github_sync && !!projectQ.data?.github_repo;

  const onSite = useCallback(
    (site: BuiltSite) => {
      setHtml(site.html);
      if (site.files.length) setCodeFiles(site.files);
      setActiveCode(0);
      setView("preview");
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["me"] });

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


  const plan = me?.profile?.plan ?? "free";

  // Usage warning (soft, non-blocking)
  const balance = me?.credits?.balance ?? null;
  const showUsageWarning = balance !== null && balance > 0 && balance <= 3;

  return (
    <div className="workspace-root flex h-[100dvh] flex-col overflow-hidden bg-workspace-canvas">
      <LiveClock />
      {/* Top bar */}
      <header className="relative z-[70] flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Link to="/" className="shrink-0">
            <CosmicWordmark size={28} />
          </Link>
          <span className="hidden text-muted-foreground sm:inline">/</span>
          <ProjectSwitcher projectId={projectId} projectName={projectQ.data?.name ?? "Loading…"} />
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="hidden items-center rounded-md border border-border bg-secondary p-0.5 lg:flex">
            <Button
              type="button" variant="ghost" size="sm"
              onClick={() => { setFocusMode("chat"); setMobilePane("chat"); setPreviewFull(false); }}
              className={focusMode === "chat" ? "bg-card shadow-sm" : "text-muted-foreground"}
            >
              <MessageSquare className="h-3.5 w-3.5" /> Chat
            </Button>
            <Button
              type="button" variant="ghost" size="sm"
              onClick={() => { setFocusMode("preview"); setMobilePane("preview"); setPreviewFull(false); setView("preview"); }}
              className={focusMode === "preview" ? "bg-card shadow-sm" : "text-muted-foreground"}
            >
              <Eye className="h-3.5 w-3.5" /> Preview
            </Button>
            <Button
              type="button" variant="ghost" size="icon-sm"
              onClick={() => { setFocusMode("split"); setMobilePane("chat"); setPreviewFull(false); setView("preview"); }}
              aria-label="Reset workspace layout"
              title="Reset workspace layout"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </div>
          {showUsageWarning && (
            <Link
              to="/usage"
              className="hidden items-center gap-1.5 rounded-md border border-warning/20 bg-warning/10 px-2.5 py-1.5 text-xs font-medium text-warning xl:flex"
            >
              <AlertTriangle className="h-3 w-3" />
              Low usage — {balance} credits left
            </Link>
          )}
          <HistoryPanel projectId={projectId} onRestored={(h) => setHtml(h)} />
          <Button
            type="button" variant="outline" size="sm"
            onClick={() => setShareOpen(true)}
            title="Share this project with your team"
          >
            <Users className="h-4 w-4" />
            <span className="hidden sm:inline">Share</span>
          </Button>
          <Button
            type="button" variant="outline" size="sm"
            onClick={() => setGithubOpen(true)}
            title="GitHub"
          >
            <Github className="h-4 w-4" />
            <span className="hidden sm:inline">
              {projectQ.data?.github_repo ? "Synced" : "GitHub"}
            </span>
          </Button>
          <Button
            type="button" size="sm"
            onClick={() => setPublishOpen(true)}
            disabled={!html}
          >
            <Rocket className="h-4 w-4" /> <span className="hidden sm:inline">Publish</span>
          </Button>
          <UserMenu />
        </div>
      </header>


      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Chat stays full-screen while the agent is working; it splits into
            two panels only once a real build has finished. */}


        {/* Chat panel */}
        <section
          className={`w-full min-w-0 flex-col border-r border-border bg-workspace-rail pb-14 transition-[width] duration-200 ease-out md:pb-0 ${
            focusMode === "preview" ? "hidden" : "md:flex"
          } ${focusMode === "chat" ? "md:w-full" : split ? "md:w-[380px] md:shrink-0" : "md:w-full"
          } ${mobilePane === "chat" ? "flex" : "hidden"}`}
        >
          <BuildChat
            projectId={projectId}
            initialPrompt={seedPrompt}
            onSite={onSite}
            activityOpen={view === "activity"}
            planOpen={view === "plan"}
            onBusyChange={setBusy}
            onPlan={(p, opts) => {
              setAgentPlan(p);
              approvePlanRef.current = opts?.approve ?? null;
              if (!p && view === "plan") setView("preview");
              if (p && opts?.open) {
                setView("plan");
                setMobilePane("preview");
              }
            }}
            onOpenActivity={(a) => {
              setActivity(a);
              setView("activity");
              setMobilePane("preview");
            }}
          />
        </section>

        {/* Preview / Code panel */}
        <section
          className={`min-w-0 flex-col bg-workspace-canvas pb-14 md:pb-0 ${
            previewFull
              ? "fixed inset-0 z-[75] flex w-full"
              : `relative w-full transition-[width] duration-200 ease-out ${
                   focusMode === "chat" ? "md:hidden md:w-0" : focusMode === "preview" ? "md:flex md:w-full" : split ? "md:flex md:flex-1" : "md:hidden md:w-0"
                } ${mobilePane === "preview" ? "flex" : "hidden"}`
          }`}
        >
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-card px-3 sm:px-5">
            <div className="flex h-full min-w-0 items-center gap-4 overflow-x-auto sm:gap-6">
              <button aria-selected={view === "preview"}
                onClick={() => setView("preview")}
                className="workspace-tab flex h-full shrink-0 items-center gap-1.5 px-0"
              >
                <Eye className="h-3.5 w-3.5" /> Preview
              </button>
              <button aria-selected={view === "code"}
                onClick={() => setView("code")}
                className="workspace-tab flex h-full shrink-0 items-center gap-1.5 px-0"
              >
                <Code2 className="h-3.5 w-3.5" /> Code
              </button>
              <button aria-selected={view === "terminal"}
                onClick={() => setView("terminal")}
                className="workspace-tab flex h-full shrink-0 items-center gap-1.5 px-0"
              >
                <Terminal className="h-3.5 w-3.5" /> Terminal
              </button>
              {agentPlan && (
                 <button aria-selected={view === "plan"}
                  onClick={() => setView("plan")}
                   className="workspace-tab flex h-full shrink-0 items-center px-0"
                >
                  Plan
                </button>
              )}
              {activity && (
                 <button aria-selected={view === "activity"}
                  onClick={() => setView("activity")}
                   className="workspace-tab flex h-full shrink-0 items-center px-0"
                >
                  Activity
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {projectQ.data?.published && projectQ.data.slug && (
                <a
                  href={`/p/${projectQ.data.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hidden items-center gap-1 text-xs text-accent hover:underline sm:flex"
                >
                  {projectQ.data.slug}.cosmic.host <ExternalLink className="h-3 w-3" />
                </a>
              )}
               <Button type="button" variant="outline" size="icon-sm"
                onClick={() => setPreviewFull((f) => !f)}
                aria-label={previewFull ? "Exit full screen" : "Open full screen"}
                title={previewFull ? "Exit full screen" : "Full screen preview"}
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
            {view === "plan" && agentPlan && (
              <PlanPanel
                plan={agentPlan}
                disabled={busy}
                onApprove={() => {
                  approvePlanRef.current?.();
                  setView("preview");
                }}
                onClose={() => setView("preview")}
              />
            )}
            {view === "activity" && activity && (
              <ActivityPanel activity={activity} onClose={() => setView("preview")} />
            )}
            {view === "activity" && !activity && (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                <ListChecks className="h-8 w-8 text-muted-foreground/60" />
                <p className="font-display text-sm font-semibold text-foreground">No activity yet</p>
                <p className="max-w-xs text-xs leading-5 text-muted-foreground">
                  Real file reads, edits, checks, and command results will appear here after the agent starts working.
                </p>
              </div>
            )}
            {view === "terminal" && <ProjectTerminal projectId={projectId} />}
            {view !== "activity" && view !== "plan" && view !== "terminal" && !html && !busy && (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                <CosmicLogo size={48} />
                <p className="text-sm">Your live preview will appear here.</p>
              </div>
            )}
            {view !== "activity" && view !== "plan" && view !== "terminal" && busy && !html && (
              <div className="flex h-full flex-col items-center justify-center gap-4">
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
                >
                  <CosmicLogo size={56} animated={false} />
                </motion.div>
                <p className="text-sm text-muted-foreground">Warp is building your site…</p>
              </div>
            )}
            {html && view === "preview" && (
              <iframe
                title="Live preview"
                srcDoc={html}
                sandbox="allow-scripts allow-same-origin"
                className="h-full w-full border-0 bg-white"
              />
            )}
            {html && view === "code" && (
              <div className="flex h-full min-h-0">
                <div className="w-48 shrink-0 overflow-y-auto border-r border-border bg-card p-2 workspace-scroll">
                  <p className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Files
                  </p>
                  {(codeFiles.length ? codeFiles : [{ path: "index.html", content: html }]).map(
                    (f, i) => (
                      <button
                        key={f.path + i}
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
            {html && view === "preview" && (
              <MadeWithCosmic
                isOwner
                plan={plan}
              />
            )}
          </div>
        </section>

        {/* Mobile pane switch */}
        <div className="fixed inset-x-0 bottom-0 z-[60] grid h-14 grid-cols-5 border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
          {([
            { label: "Chat", icon: MessageSquare, pane: "chat" as const, target: "preview" as const },
            { label: "Preview", icon: Eye, pane: "preview" as const, target: "preview" as const },
            { label: "Code", icon: Code2, pane: "preview" as const, target: "code" as const },
            { label: "Activity", icon: ListChecks, pane: "preview" as const, target: "activity" as const },
            { label: "Terminal", icon: Terminal, pane: "preview" as const, target: "terminal" as const },
          ]).map((item) => {
            const active = item.pane === "chat" ? mobilePane === "chat" : mobilePane === "preview" && view === item.target;
            const Icon = item.icon;
            return (
              <button key={item.label} type="button" onClick={() => { setMobilePane(item.pane); if (item.pane === "preview") setView(item.target); }} className={`flex min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${active ? "text-primary" : "text-muted-foreground"}`}>
                <Icon className="h-4 w-4" />{item.label}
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
        onPublish={async (name) => {
          const res = await publishFn({ data: { projectId, siteName: name } });
          qc.invalidateQueries({ queryKey: ["project", projectId] });
          qc.invalidateQueries({ queryKey: ["projects"] });
          return res.slug;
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
  onPublish,
  projectId,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  defaultName: string;
  existingSlug?: string | null;
  onPublish: (name: string) => Promise<string | null>;
}) {
  const [name, setName] = useState(defaultName);
  const [loading, setLoading] = useState(false);
  const [slug, setSlug] = useState<string | null>(existingSlug ?? null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setName(defaultName);
      setSlug(existingSlug ?? null);
    }
  }, [open, defaultName, existingSlug]);

  const liveUrl =
    slug && typeof window !== "undefined" ? `${window.location.origin}/p/${slug}` : "";

  async function publish() {
    if (!name.trim()) return;
    setLoading(true);
    try {
      const s = await onPublish(name.trim());
      setSlug(s);
      toast.success("Published! Your site is live.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Publish failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass border-border/60">
        <DialogHeader>
          <DialogTitle className="font-display">Publish your site</DialogTitle>
          <DialogDescription>
            Choose a name. Your site goes live at{" "}
            <span className="text-accent">name.cosmic.host</span>.
          </DialogDescription>
        </DialogHeader>

        <VercelPublish projectId={projectId} />

        {!slug ? (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium">Site name</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="my-awesome-site"
              />
              <p className="mt-1.5 text-xs text-muted-foreground">
                Will be published at{" "}
                <span className="text-foreground">
                  {name
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/^-|-$/g, "") || "site"}
                  .cosmic.host
                </span>
              </p>
            </div>
            <button
              onClick={publish}
              disabled={loading || !name.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Rocket className="h-4 w-4" />
              )}
              Publish to Warp
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-accent/30 bg-accent/5 p-4 text-center">
              <p className="text-sm text-muted-foreground">Your site is live at</p>
              <a
                href={liveUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 block break-all font-display text-lg font-semibold text-gradient-cosmic hover:underline"
              >
                {liveUrl}
              </a>
            </div>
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
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
