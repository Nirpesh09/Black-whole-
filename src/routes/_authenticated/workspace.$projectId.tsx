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
} from "lucide-react";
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

export const Route = createFileRoute("/_authenticated/workspace/$projectId")({
  validateSearch: (s: Record<string, unknown>): { fresh?: boolean } => ({
    fresh: s.fresh === true || s.fresh === "true",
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
  const [busy, setBusy] = useState(false);
  // Full-screen chat while the agent is working; split view only after a real build.
  const split = !!html && !busy;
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
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <LiveClock />
      {/* Top bar */}
      <header className="flex shrink-0 items-center justify-between border-b border-border/60 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Link to="/" className="shrink-0">
            <CosmicWordmark size={28} />
          </Link>
          <span className="text-muted-foreground">/</span>
          <ProjectSwitcher projectId={projectId} projectName={projectQ.data?.name ?? "Loading…"} />
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden items-center rounded-lg border border-border/60 bg-card/60 p-0.5 sm:flex">
            <button
              type="button"
              onClick={() => { setFocusMode("chat"); setMobilePane("chat"); setPreviewFull(false); }}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium ${focusMode === "chat" ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
            >
              <MessageSquare className="h-3.5 w-3.5" /> Chat
            </button>
            <button
              type="button"
              onClick={() => { setFocusMode("preview"); setMobilePane("preview"); setPreviewFull(false); setView("preview"); }}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium ${focusMode === "preview" ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
            >
              <Eye className="h-3.5 w-3.5" /> Preview
            </button>
            <button
              type="button"
              onClick={() => { setFocusMode("split"); setMobilePane("chat"); setPreviewFull(false); setView("preview"); }}
              className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
              aria-label="Reset workspace layout"
              title="Reset workspace layout"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
          {showUsageWarning && (
            <Link
              to="/usage"
              className="hidden items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 border border-amber-200 hover:bg-amber-100 sm:flex"
            >
              <AlertTriangle className="h-3 w-3" />
              Low usage — {balance} credits left
            </Link>
          )}
          <HistoryPanel projectId={projectId} onRestored={(h) => setHtml(h)} />
          <button
            onClick={() => setGithubOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-border/60 px-3 py-1.5 text-sm font-medium transition-colors hover:bg-secondary"
            title="GitHub"
          >
            <Github className="h-4 w-4" />
            <span className="hidden sm:inline">
              {projectQ.data?.github_repo ? "Synced" : "GitHub"}
            </span>
          </button>
          <button
            onClick={() => setPublishOpen(true)}
            disabled={!html}
            className="flex items-center gap-1.5 rounded-lg bg-gradient-cosmic px-3 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <Rocket className="h-4 w-4" /> Publish
          </button>
          <UserMenu />
        </div>
      </header>


      <div className="flex min-h-0 flex-1">
        {/* Chat stays full-screen while the agent is working; it splits into
            two panels only once a real build has finished. */}


        {/* Chat panel */}
        <section
          className={`w-full min-w-0 flex-col border-r border-white/10 bg-black transition-[width] duration-700 ease-in-out ${
            focusMode === "preview" ? "hidden" : "md:flex"
          } ${focusMode === "chat" ? "md:w-full" : split ? "md:w-[36%] lg:w-[32%]" : "md:w-full"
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
          className={`min-w-0 flex-col bg-[oklch(0.1_0.006_286)] ${
            previewFull
              ? "fixed inset-0 z-[60] flex w-full"
              : `relative w-full transition-[width] duration-700 ease-in-out ${
                  focusMode === "chat" ? "md:hidden md:w-0" : focusMode === "preview" ? "md:flex md:w-full" : split ? "md:flex md:w-[64%] lg:w-[68%]" : "md:hidden md:w-0"
                } ${mobilePane === "preview" ? "flex" : "hidden"}`
          }`}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-border/60 px-3 py-2">
            <div className="flex items-center gap-1 rounded-lg bg-card/60 p-0.5">
              <button
                onClick={() => setView("preview")}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors ${
                  view === "preview" ? "bg-secondary text-foreground" : "text-muted-foreground"
                }`}
              >
                <Eye className="h-3.5 w-3.5" /> Preview
              </button>
              <button
                onClick={() => setView("code")}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors ${
                  view === "code" ? "bg-secondary text-foreground" : "text-muted-foreground"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" /> Code
              </button>
              <button
                onClick={() => setView("terminal")}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors ${view === "terminal" ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
              >
                <Terminal className="h-3.5 w-3.5" /> Terminal
              </button>
              {agentPlan && (
                <button
                  onClick={() => setView("plan")}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors ${
                    view === "plan" ? "bg-secondary text-foreground" : "text-muted-foreground"
                  }`}
                >
                  Plan
                </button>
              )}
              {activity && (
                <button
                  onClick={() => setView("activity")}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors ${
                    view === "activity" ? "bg-secondary text-foreground" : "text-muted-foreground"
                  }`}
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
              <button
                onClick={() => setPreviewFull((f) => !f)}
                className="grid h-8 w-8 place-items-center rounded-lg border border-border/60 bg-card/60 text-muted-foreground transition-colors hover:text-foreground"
                aria-label={previewFull ? "Exit full screen" : "Open full screen"}
                title={previewFull ? "Exit full screen" : "Full screen preview"}
              >
                {previewFull ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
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
                <div className="w-48 shrink-0 overflow-y-auto border-r border-border/60 bg-card/40 p-2 cosmic-scroll">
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
                <pre className="h-full flex-1 overflow-auto p-4 text-xs leading-relaxed cosmic-scroll">
                  <code className="font-mono text-muted-foreground">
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
        <div className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-border/60 bg-card/90 p-1 shadow-elevated backdrop-blur md:hidden">
          <button
            onClick={() => setMobilePane("chat")}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              mobilePane === "chat" ? "bg-gradient-cosmic text-white" : "text-muted-foreground"
            }`}
          >
            Chat
          </button>
          <button
            onClick={() => setMobilePane("preview")}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              mobilePane === "preview" ? "bg-gradient-cosmic text-white" : "text-muted-foreground"
            }`}
          >
            Preview
          </button>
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
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-cosmic py-3 font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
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
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-cosmic py-2.5 text-sm font-semibold text-white hover:opacity-90"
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
