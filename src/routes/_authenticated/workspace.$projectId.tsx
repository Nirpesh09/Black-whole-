import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Code2,
  Eye,
  Loader2,
  Rocket,
  PanelLeftClose,
  PanelLeftOpen,
  MessageSquarePlus,
  ExternalLink,
  Copy,
  Check,
  AlertTriangle,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { CosmicWordmark, CosmicLogo } from "@/components/cosmic/cosmic-logo";
import { LiveClock } from "@/components/cosmic/cosmic-background";
import { UserMenu } from "@/components/cosmic/user-menu";
import { MadeWithCosmic } from "@/components/cosmic/made-with-cosmic";
import { BuildChat, type BuiltSite } from "@/components/workspace/BuildChat";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getProject, listProjects } from "@/lib/projects.functions";
import { publishProject } from "@/lib/projects.functions";
import { setPlan } from "@/lib/user.functions";
import { useMe } from "@/hooks/use-me";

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
  const setPlanFn = useServerFn(setPlan);

  const [html, setHtml] = useState<string>("");
  const [codeFiles, setCodeFiles] = useState<{ path: string; content: string }[]>([]);
  const [activeCode, setActiveCode] = useState(0);
  const [view, setView] = useState<"preview" | "code">("preview");
  const [mobilePane, setMobilePane] = useState<"chat" | "preview">("chat");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [previewFull, setPreviewFull] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [seedPrompt, setSeedPrompt] = useState<string | null>(null);
  const seededRef = useRef(false);

  const projectQ = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject({ data: { id: projectId } }),
  });
  const projectsQ = useQuery({ queryKey: ["projects"], queryFn: () => listProjects() });

  const busy = false;

  // Hydrate the preview from what's already stored for this project.
  useEffect(() => {
    if (projectQ.data?.preview_html) setHtml(projectQ.data.preview_html);
  }, [projectQ.data?.preview_html]);

  // A brand-new project auto-starts from its brief exactly once.
  useEffect(() => {
    if (!projectQ.data || seededRef.current) return;
    seededRef.current = true;
    if (fresh && projectQ.data.prompt && !projectQ.data.preview_html) {
      setSeedPrompt(projectQ.data.prompt);
      navigate({
        to: "/workspace/$projectId",
        params: { projectId },
        search: {},
        replace: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectQ.data]);

  const onSite = useCallback(
    (site: BuiltSite) => {
      setHtml(site.html);
      if (site.files.length) setCodeFiles(site.files);
      setActiveCode(0);
      setView("preview");
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
    [qc, projectId],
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
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSidebarOpen((o) => !o)}
            className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary"
          >
            {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
          </button>
          <Link to="/"><CosmicWordmark size={28} /></Link>
          <span className="ml-2 hidden truncate text-sm text-muted-foreground sm:block">
            / {projectQ.data?.name ?? "Loading…"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {showUsageWarning && (
            <Link
              to="/usage"
              className="hidden items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 border border-amber-200 hover:bg-amber-100 sm:flex"
            >
              <AlertTriangle className="h-3 w-3" />
              Low usage — {balance} credits left
            </Link>
          )}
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
        {/* History sidebar */}
        <AnimatePresence initial={false}>
          {sidebarOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 256, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              className="shrink-0 overflow-hidden border-r border-border/60 bg-sidebar"
            >
              <div className="flex h-full w-64 flex-col">
                <div className="p-3">
                  <Link
                    to="/"
                    className="flex items-center gap-2 rounded-lg border border-border/60 bg-card/50 px-3 py-2 text-sm font-medium transition-colors hover:bg-secondary"
                  >
                    <MessageSquarePlus className="h-4 w-4" /> New project
                  </Link>
                </div>
                <div className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  History
                </div>
                <div className="flex-1 space-y-1 overflow-y-auto p-2 cosmic-scroll">
                  {projectsQ.data?.map((p) => (
                    <Link
                      key={p.id}
                      to="/workspace/$projectId"
                      params={{ projectId: p.id }}
                      search={{}}
                      className={`block truncate rounded-lg px-3 py-2 text-sm transition-colors ${
                        p.id === projectId
                          ? "bg-secondary text-foreground"
                          : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                      }`}
                    >
                      {p.name}
                      {p.published && <span className="ml-1.5 text-xs text-accent">●</span>}
                    </Link>
                  ))}
                  {projectsQ.data?.length === 0 && (
                    <p className="px-3 py-2 text-sm text-muted-foreground">No projects yet.</p>
                  )}
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Chat panel */}
        <section
          className={`w-full min-w-0 flex-col border-r border-border/60 md:flex md:w-1/2 ${
            mobilePane === "chat" ? "flex" : "hidden"
          }`}
        >
          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4 cosmic-scroll">
            {chat.map((item) => {
              if (item.type === "user") {
                return (
                  <div key={item.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">
                      {item.content}
                    </div>
                  </div>
                );
              }
              if (item.type === "questions") {
                return (
                  <ClarifyCard
                    key={item.id}
                    questions={item.questions}
                    onSubmit={onAnswers}
                    disabled={busy}
                  />
                );
              }
              if (item.type === "error") {
                return (
                  <div key={item.id} className="flex gap-3">
                    <div className="mt-0.5 shrink-0">
                      <CosmicLogo size={26} animated={false} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3">
                        <div className="flex items-center gap-2 text-sm font-medium text-destructive">
                          <AlertTriangle className="h-4 w-4" /> Build failed
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">{item.message}</p>
                        <button
                          onClick={retryLast}
                          disabled={busy}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-gradient-cosmic px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Retry build
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={item.id} className="flex gap-3">
                  <div className="mt-0.5 shrink-0">
                    <CosmicLogo size={26} animated={false} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    {item.plan && item.plan.length > 0 && (
                      <div className="rounded-xl border border-border/50 bg-card/40 p-3">
                        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          Action plan
                        </p>
                        <ul className="space-y-1.5">
                          {item.plan.map((step, i) => (
                            <li key={i} className="flex gap-2 text-sm">
                              <span className="font-mono text-xs text-primary">{i + 1}.</span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {item.files && item.files.length > 0 && (
                      <div className="text-xs text-muted-foreground">
                        Created {item.files.length} files
                      </div>
                    )}
                    {item.content && <p className="text-sm leading-relaxed">{item.content}</p>}
                  </div>
                </div>
              );
            })}

            {/* Live status — driven by real backend events:
                thinking → glow (planBuild running)
                working  → sentence streams (real planSentence) → box (real file paths)
                done     → pill (1.5s internal delay, then 3.5s workspace dismiss) */}
            {(phase === "thinking" || phase === "working" || phase === "done") && (
              <div className="flex gap-3">
                <div className="mt-0.5 shrink-0">
                  <CosmicLogo size={26} animated={phase === "thinking" || phase === "working"} />
                </div>
                <div className="min-w-0 flex-1 flex items-start py-0.5">
                  <AgentStatus
                    phase={phase === "thinking" ? "thinking" : phase === "done" ? "done" : "working"}
                    planSentence={planSentence || undefined}
                    currentFile={files[activeFile] ?? undefined}
                    totalFiles={files.length}
                    allFiles={files}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="shrink-0 border-t border-border/60 p-3">
            <div className="flex items-end gap-2 rounded-xl border border-border/60 bg-card/60 p-2">
              <button
                onClick={() => composerFileRef.current?.click()}
                disabled={busy}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-40"
                aria-label="Attach a file"
                title="Attach a file"
              >
                <Paperclip className="h-4 w-4" />
              </button>
              <input
                ref={composerFileRef}
                type="file"
                multiple
                accept="image/*,.pdf,.txt,.md"
                className="hidden"
                onChange={(e) => {
                  const n = e.target.files?.length ?? 0;
                  if (n) {
                    setFollowUp((p) => `${p}${p ? " " : ""}[Attached ${n} file(s)] `);
                    toast.success(`${n} file(s) attached`);
                  }
                  e.target.value = "";
                }}
              />
              <button
                onClick={() => setPluginsOpen(true)}
                disabled={busy}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-40"
                aria-label="Add plugins & integrations"
                title="Plugins & integrations"
              >
                <Puzzle className="h-4 w-4" />
              </button>
              <AtMentionTextarea
                value={followUp}
                onChange={setFollowUp}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendFollowUp();
                  }
                }}
                rows={1}
                disabled={busy || phase === "asking"}
                placeholder={phase === "asking" ? "Answer the questions above…" : "Ask Warp to change… (type @ to mention an integration)"}
                className="max-h-32 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-muted-foreground disabled:opacity-50"
                options={MENTION_OPTIONS}
              />
              <button
                onClick={sendFollowUp}
                disabled={busy || !followUp.trim() || phase === "asking"}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gradient-cosmic text-white transition-transform hover:scale-105 disabled:scale-100 disabled:opacity-40"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <PluginsDialog
            open={pluginsOpen}
            onOpenChange={setPluginsOpen}
            connected={connected}
            onToggle={toggle}
          />
        </section>

        {/* Preview / Code panel */}
        <section
          className={`min-w-0 flex-col bg-[oklch(0.1_0.006_286)] ${
            previewFull
              ? "fixed inset-0 z-[60] flex w-full"
              : `relative w-full md:flex md:w-1/2 ${mobilePane === "preview" ? "flex" : "hidden"}`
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
                {previewFull ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="relative min-h-0 flex-1">
            {!html && !busy && (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                <CosmicLogo size={48} />
                <p className="text-sm">Your live preview will appear here.</p>
              </div>
            )}
            {busy && !html && (
              <div className="flex h-full flex-col items-center justify-center gap-4">
                <motion.div animate={{ rotate: 360 }} transition={{ duration: 3, repeat: Infinity, ease: "linear" }}>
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
                onUpgrade={async () => {
                  await setPlanFn({ data: { plan: "pro" } });
                  qc.invalidateQueries({ queryKey: ["me"] });
                  toast.success("Upgraded to Pro — badge removed!");
                }}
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
    </div>
  );
}

function PublishDialog({
  open,
  onOpenChange,
  defaultName,
  existingSlug,
  onPublish,
}: {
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

  const liveUrl = slug && typeof window !== "undefined" ? `${window.location.origin}/p/${slug}` : "";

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
            Choose a name. Your site goes live at <span className="text-accent">name.cosmic.host</span>.
          </DialogDescription>
        </DialogHeader>

        {!slug ? (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium">Site name</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="my-awesome-site" />
              <p className="mt-1.5 text-xs text-muted-foreground">
                Will be published at{" "}
                <span className="text-foreground">
                  {name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "site"}.cosmic.host
                </span>
              </p>
            </div>
            <button
              onClick={publish}
              disabled={loading || !name.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-cosmic py-3 font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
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
