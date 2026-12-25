import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Github,
  ExternalLink,
  RefreshCw,
  Upload,
  Download,
  Unplug,
  GitPullRequest,
  GitMerge,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  githubStatus,
  beginGithubOAuth,
  connectGithub,
  disconnectGithub,
  listGithubRepos,
  linkGithubRepo,
  pushProjectToGithub,
  pullProjectFromGithub,
  openProjectPullRequest,
  listProjectPullRequests,
  mergeProjectPullRequest,
  importGithubRepo,
} from "@/lib/github.functions";

const TOKEN_URL =
  "https://github.com/settings/tokens/new?scopes=repo&description=Black Whole%20AI%20one-click%20sync";

export function useGithubStatus(enabled = true) {
  const fn = useServerFn(githubStatus);
  return useQuery({
    queryKey: ["github-status"],
    // Bound the call client-side too: if the server function transport itself
    // stalls, the query errors after 12s (one retry) instead of spinning
    // "Checking connection…" forever. The Settings row then falls through to
    // "Not connected" with its Connect button, which re-runs the check.
    queryFn: () =>
      Promise.race([
        fn(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("github-status-timeout")), 12_000),
        ),
      ]),
    enabled,
    retry: 1,
  });
}

export function GithubDialog({
  open,
  onOpenChange,
  projectId,
  projectName,
  linkedRepo,
  onPulled,
  onImported,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  projectId?: string;
  projectName?: string;
  files?: { path: string; content: string }[];
  linkedRepo?: string | null;
  autoSync?: boolean;
  onPulled?: (html: string) => void;
  /** Import mode (no projectId): fires with the new project id. */
  onImported?: (projectId: string) => void;
}) {
  const qc = useQueryClient();
  const status = useGithubStatus(open);
  const connect = useServerFn(connectGithub);
  const beginOauth = useServerFn(beginGithubOAuth);
  const disconnect = useServerFn(disconnectGithub);
  const push = useServerFn(pushProjectToGithub);
  const pull = useServerFn(pullProjectFromGithub);
  const openPr = useServerFn(openProjectPullRequest);
  const listProjectPullRequestsFn = useServerFn(listProjectPullRequests);
  const mergePr = useServerFn(mergeProjectPullRequest);
  const link = useServerFn(linkGithubRepo);
  const importRepo = useServerFn(importGithubRepo);

  const listRepos = useServerFn(listGithubRepos);
  const reposQ = useQuery({
    queryKey: ["github-repos"],
    queryFn: () => listRepos(),
    enabled: open && !!status.data?.connected,
  });

  const prsQ = useQuery({
    queryKey: ["github-prs", projectId, linkedRepo],
    queryFn: () => listProjectPullRequestsFn({ data: { projectId: projectId! } }),
    enabled: open && !!status.data?.connected && !!projectId && !!linkedRepo,
  });

  const [token, setToken] = useState("");
  const [repoSearch, setRepoSearch] = useState("");
  const [repoName, setRepoName] = useState("");
  const [confirmedAction, setConfirmedAction] = useState<"pull" | "push" | "pr" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, fn: () => Promise<void>) {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "GitHub request failed");
    } finally {
      setBusy(null);
    }
  }

  const connected = status.data?.connected;
  const visibleRepos = (reposQ.data ?? []).filter((r) =>
    r.fullName.toLowerCase().includes(repoSearch.trim().toLowerCase()),
  );
  const importSelected = (name: string) =>
    run(`import:${name}`, async () => {
      const res = await importRepo({ data: { repo: name } });
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["projects-page"] });
      toast.success(
        `Imported ${name} · ${res.files} source files${res.skipped ? ` · ${res.skipped} unsupported items skipped` : ""}`,
      );
      onOpenChange(false);
      onImported?.(res.projectId);
    });
  const refreshProject = () => {
    qc.invalidateQueries({ queryKey: ["project", projectId] });
    qc.invalidateQueries({ queryKey: ["project-files", projectId] });
    qc.invalidateQueries({ queryKey: ["projects"] });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (busy && !value) return;
        if (!value) {
          setConfirmedAction(null);
          setToken("");
        }
        onOpenChange(value);
      }}
    >
      <DialogContent className="glass max-h-[85vh] overflow-y-auto border-border/60 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Github className="h-5 w-5" /> {projectId ? "GitHub sync" : "Import from GitHub"}
          </DialogTitle>
          <DialogDescription>
            {connected
              ? projectId
                ? `Connected as ${status.data?.username}. Pull or explicitly push a source revision.`
                : `Connected as ${status.data?.username}. Choose a repository to bring its source into your workspace.`
              : "Connect GitHub once — then push and pull your projects in one click."}
          </DialogDescription>
        </DialogHeader>

        {status.isLoading && (
          <div className="flex justify-center py-8">
            <Spinner className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {!status.isLoading && !connected && (
          <div className="space-y-3">
            <button
              disabled={busy === "oauth"}
              onClick={() =>
                run("oauth", async () => {
                  const res = await beginOauth();
                  try {
                    if (!projectId) sessionStorage.setItem("bw-github-return-import", "1");
                    else sessionStorage.removeItem("bw-github-return-import");
                  } catch {
                    /* use dashboard fallback */
                  }
                  window.location.href = res.url;
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-foreground px-4 py-2.5 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {busy === "oauth" ? (
                <Spinner className="h-4 w-4 animate-spin" />
              ) : (
                <Github className="h-4 w-4" />
              )}{" "}
              Connect GitHub in one click
            </button>
            <p className="text-center text-xs text-muted-foreground">
              Authorize once on GitHub — no token copying. Your account links instantly and push,
              pull and sync all unlock.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <div className="h-px flex-1 bg-border/60" />
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                or paste a token manually
              </span>
              <div className="h-px flex-1 bg-border/60" />
            </div>
            <details className="group">
              <summary className="cursor-pointer list-none text-xs text-muted-foreground transition-colors hover:text-foreground">
                Advanced: create a personal access token <ExternalLink className="inline h-3 w-3" />
              </summary>
              <div className="mt-2 space-y-2">
                <a
                  href={TOKEN_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-2 rounded-lg border border-border/60 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
                >
                  <Github className="h-4 w-4" /> Create access token on GitHub{" "}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <p className="text-xs text-muted-foreground">
                  The page opens with the right permissions pre-selected. Generate it, then paste it
                  below — we store it securely on the server, never in your browser.
                </p>
              </div>
            </details>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="ghp_…"
                  type="password"
                />
              </div>
              <button
                disabled={!token.trim() || busy === "connect"}
                onClick={() =>
                  run("connect", async () => {
                    const res = await connect({ data: { token: token.trim() } });
                    setToken("");
                    qc.setQueryData(["github-status"], res);
                    qc.invalidateQueries({ queryKey: ["github-status"] });
                    toast.success(`Connected as ${res.username}`);
                  })
                }
                className="shrink-0 rounded-lg bg-gradient-cosmic px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
              >
                {busy === "connect" ? <Spinner className="h-4 w-4 animate-spin" /> : "Connect"}
              </button>
            </div>
          </div>
        )}

        {connected && (
          <div className="space-y-4">
            {!projectId && (
              <div className="rounded-xl border border-border/60 bg-card/50 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Choose a repository
                  </p>
                  <button
                    onClick={() => reposQ.refetch()}
                    className="text-muted-foreground hover:text-foreground"
                    aria-label="Refresh repositories"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${reposQ.isFetching ? "animate-spin" : ""}`}
                    />
                  </button>
                </div>
                <Input
                  className="mt-3"
                  value={repoSearch}
                  onChange={(e) => setRepoSearch(e.target.value)}
                  placeholder="Search owner / repository"
                  aria-label="Search repositories"
                />
                <div className="mt-2 flex gap-2">
                  <Input
                    value={repoName}
                    onChange={(e) => setRepoName(e.target.value)}
                    placeholder="owner/repository"
                    aria-label="Repository full name"
                  />
                  <button
                    type="button"
                    disabled={!!busy || !/^[\w.-]+\/[\w.-]+$/.test(repoName.trim())}
                    className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50"
                    onClick={() => importSelected(repoName.trim())}
                  >
                    Import
                  </button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Imports up to 250 supported UTF-8 source files, preserving folders. Unsupported
                  assets and secret paths are skipped; their remote originals stay intact. This is a
                  source snapshot, not a full Git history clone. Framework previews may require a
                  build runtime.
                </p>
                <div className="mt-2 max-h-72 space-y-1 overflow-y-auto cosmic-scroll">
                  {reposQ.isLoading && (
                    <p className="px-2 py-3 text-sm text-muted-foreground">Loading repositories…</p>
                  )}
                  {visibleRepos.map((r) => (
                    <button
                      key={r.fullName}
                      disabled={!!busy}
                      onClick={() => importSelected(r.fullName)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50"
                    >
                      <span className="truncate">{r.fullName}</span>
                      {busy === `import:${r.fullName}` ? (
                        <Spinner className="h-3.5 w-3.5 shrink-0 animate-spin" />
                      ) : (
                        r.private && <span className="text-[10px] uppercase">private</span>
                      )}
                    </button>
                  ))}
                  {reposQ.isError && (
                    <p role="alert" className="px-2 py-3 text-sm text-destructive">
                      Could not load repositories. Refresh or reconnect GitHub.
                    </p>
                  )}
                  {!reposQ.isLoading && !reposQ.isError && visibleRepos.length === 0 && (
                    <p className="px-2 py-2 text-sm text-muted-foreground">
                      No repositories found.
                    </p>
                  )}
                </div>
              </div>
            )}
            {projectId && (
              <>
                <div className="rounded-xl border border-border/60 bg-card/50 p-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    This project
                  </p>
                  <p className="mt-1 truncate text-sm">
                    {linkedRepo ? (
                      <a
                        className="text-accent hover:underline"
                        href={`https://github.com/${linkedRepo}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {linkedRepo}
                      </a>
                    ) : (
                      <span className="text-muted-foreground">
                        Not linked yet — pushing creates{" "}
                        <span className="text-foreground">{projectName}</span>
                      </span>
                    )}
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setConfirmedAction("push")}
                      className="flex items-center justify-center gap-1.5 rounded-lg bg-gradient-cosmic px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
                      disabled={!!busy}
                    >
                      {busy === "push" ? (
                        <Spinner className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      Push project
                    </button>
                    <button
                      onClick={() => setConfirmedAction("pull")}
                      disabled={!linkedRepo || !!busy}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-border/60 px-3 py-2 text-sm font-medium disabled:opacity-40"
                    >
                      {busy === "pull" ? (
                        <Spinner className="h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                      Pull latest
                    </button>
                  </div>

                  <div className="mt-2 grid grid-cols-1">
                    <button
                      onClick={() => setConfirmedAction("pr")}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-border/60 px-3 py-2 text-sm font-medium transition-colors hover:bg-secondary disabled:opacity-40"
                      disabled={!!busy}
                    >
                      {busy === "pr" ? (
                        <Spinner className="h-4 w-4 animate-spin" />
                      ) : (
                        <GitPullRequest className="h-4 w-4" />
                      )}
                      Open pull request
                    </button>
                  </div>

                  {!!linkedRepo && !!prsQ.data?.length && (
                    <div className="mt-3 rounded-lg border border-border/60 p-2">
                      <p className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Open pull requests
                      </p>
                      <div className="mt-1 space-y-1">
                        {prsQ.data.map((pr) => (
                          <div
                            key={pr.number}
                            className="flex items-center justify-between gap-2 rounded-lg px-1.5 py-1.5 text-sm"
                          >
                            <a
                              href={pr.url}
                              target="_blank"
                              rel="noreferrer"
                              className="min-w-0 truncate text-muted-foreground transition-colors hover:text-foreground hover:underline"
                            >
                              <GitPullRequest className="mr-1 inline h-3.5 w-3.5 text-emerald-400" />
                              #{pr.number} {pr.title}
                            </a>
                            <button
                              onClick={() =>
                                run(`merge:${pr.number}`, async () => {
                                  await mergePr({
                                    data: { projectId, prNumber: pr.number, branch: pr.branch },
                                  });
                                  qc.invalidateQueries({ queryKey: ["github-prs", projectId] });
                                  toast.success(`Pull request #${pr.number} merged`);
                                })
                              }
                              disabled={busy === `merge:${pr.number}`}
                              className="flex shrink-0 items-center gap-1 rounded-md bg-gradient-cosmic px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40"
                            >
                              {busy === `merge:${pr.number}` ? (
                                <Spinner className="h-3 w-3 animate-spin" />
                              ) : (
                                <GitMerge className="h-3 w-3" />
                              )}
                              Merge
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-3 rounded-lg border border-border/60 p-3 text-xs text-muted-foreground">
                    GitHub writes are manual. Push preserves remote-only files and rejects changes
                    to the remote branch since your last pull. Pull keeps previous source
                    checkpoints.
                  </div>
                  {confirmedAction && (
                    <div
                      role="alert"
                      className="mt-3 space-y-3 rounded-lg border border-border p-3"
                    >
                      <p className="text-sm font-medium">
                        {confirmedAction === "pull"
                          ? "Replace active project source with the linked repository? Previous source revisions are retained."
                          : confirmedAction === "push"
                            ? linkedRepo
                              ? "Commit your saved source to the linked default branch?"
                              : "Create a private repository and commit your saved source?"
                            : "Create a new review branch and open a pull request with your saved source?"}
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={!!busy}
                          className="rounded-md bg-foreground px-3 py-2 text-sm text-background disabled:opacity-50"
                          onClick={() => {
                            const action = confirmedAction;
                            setConfirmedAction(null);
                            run(action, async () => {
                              if (action === "pull") {
                                const res = await pull({ data: { projectId, confirmed: true } });
                                onPulled?.(res.html);
                                refreshProject();
                                toast.success(
                                  `Pulled ${res.files} source files${res.skipped ? ` · ${res.skipped} unsupported items skipped` : ""}`,
                                );
                              } else if (action === "push") {
                                const res = await push({ data: { projectId, confirmed: true } });
                                refreshProject();
                                toast.success(`Pushed to ${res.repo}`);
                              } else {
                                const res = await openPr({ data: { projectId, confirmed: true } });
                                refreshProject();
                                qc.invalidateQueries({ queryKey: ["github-prs", projectId] });
                                toast.success(`Pull request #${res.prNumber} opened`);
                              }
                            });
                          }}
                        >
                          Confirm {confirmedAction === "pr" ? "pull request" : confirmedAction}
                        </button>
                        <button
                          type="button"
                          className="rounded-md border px-3 py-2 text-sm"
                          onClick={() => setConfirmedAction(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-border/60 bg-card/50 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Or connect an existing repo
                    </p>
                    <button
                      onClick={() => reposQ.refetch()}
                      className="text-muted-foreground hover:text-foreground"
                      aria-label="Refresh repositories"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${reposQ.isFetching ? "animate-spin" : ""}`}
                      />
                    </button>
                  </div>
                  <div className="mt-2 max-h-44 space-y-1 overflow-y-auto cosmic-scroll">
                    {reposQ.data?.map((r) => (
                      <button
                        key={r.fullName}
                        onClick={() =>
                          run("link", async () => {
                            const res = await link({
                              data: { projectId, repo: r.fullName, autoSync: false },
                            });
                            if (res.pulledHtml) onPulled?.(res.pulledHtml);
                            qc.invalidateQueries({ queryKey: ["project", projectId] });
                            toast.success(`Linked ${res.repo}. Pull when you are ready.`);
                          })
                        }
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                      >
                        <span className="truncate">{r.fullName}</span>
                        {r.private && <span className="text-[10px] uppercase">private</span>}
                      </button>
                    ))}
                    {reposQ.data?.length === 0 && (
                      <p className="px-2 py-2 text-sm text-muted-foreground">
                        No repositories found.
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}

            <button
              onClick={() =>
                run("disconnect", async () => {
                  await disconnect();
                  qc.setQueryData(["github-status"], { connected: false });
                  qc.invalidateQueries({ queryKey: ["github-status"] });
                  toast.success("GitHub disconnected");
                })
              }
              className="flex items-center gap-1.5 text-xs text-destructive hover:underline"
            >
              <Unplug className="h-3.5 w-3.5" /> Disconnect GitHub
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
