import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  ExternalLink,
  FileCode,
  Globe,
  Lock,
  Mail,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { siteConsoleViewAction } from "@/lib/site-console-view";
import {
  deleteSiteFile,
  getSiteConsole,
  markSubmissionsRead,
  rollbackSite,
  saveSiteFile,
  updateSiteSettings,
  verifySite,
} from "@/lib/site-platform.functions";

export const Route = createFileRoute("/_authenticated/site/$projectId")({
  head: () => ({ meta: [{ title: "Your site — Black Whole" }] }),
  component: SiteConsolePage,
});

type ConsoleData = Awaited<ReturnType<typeof getSiteConsole>>;
type Tab = "files" | "settings" | "messages" | "versions" | "checks";

function SiteConsolePage() {
  const { projectId } = Route.useParams();
  const load = useServerFn(getSiteConsole);
  const saveFile = useServerFn(saveSiteFile);
  const removeFile = useServerFn(deleteSiteFile);
  const saveSettings = useServerFn(updateSiteSettings);
  const markRead = useServerFn(markSubmissionsRead);
  const rollback = useServerFn(rollbackSite);
  const runChecks = useServerFn(verifySite);

  const [data, setData] = useState<ConsoleData | null>(null);
  const [tab, setTab] = useState<Tab>("files");
  const [activePath, setActivePath] = useState("/index.html");
  const [draft, setDraft] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await load({ data: { projectId } });
      setData(next);
      if (!next.files[activePath] && Object.keys(next.files).length) {
        setActivePath(Object.keys(next.files)[0]);
      }
      return next;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load your site");
      return null;
    }
  }, [load, projectId, activePath]);

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    if (data?.files[activePath] !== undefined) {
      setDraft(data.files[activePath]);
      setDirty(false);
    }
  }, [activePath, data]);

  const paths = useMemo(() => Object.keys(data?.files ?? {}).sort(), [data]);
  const unread = data?.submissions.filter((s) => !s.read).length ?? 0;
  const issues = data?.issues ?? [];

  const onSave = async () => {
    setBusy("save");
    try {
      await saveFile({ data: { projectId, path: activePath, content: draft } });
      await refresh();
      setDirty(false);
      toast.success("Saved and live on your site");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save");
    } finally {
      setBusy(null);
    }
  };

  const onAddFile = async () => {
    const name = window.prompt("New page path (for example /about.html)");
    if (!name) return;
    const path = name.startsWith("/") ? name : `/${name}`;
    const skeleton = `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width,initial-scale=1">\n  <title>New page</title>\n</head>\n<body>\n  <h1>New page</h1>\n  <p><a href="/index.html">Back home</a></p>\n</body>\n</html>\n`;
    setBusy("add");
    try {
      await saveFile({ data: { projectId, path, content: skeleton } });
      await refresh();
      setActivePath(path);
      toast.success("Page added");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add page");
    } finally {
      setBusy(null);
    }
  };

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b0b0c] text-white/60">
        <Spinner className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const viewAction = siteConsoleViewAction(data.project.published, data.liveUrl);
  const viewClass =
    "inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/80 hover:bg-white/5";

  const tabs: Array<{ id: Tab; label: string; badge?: number }> = [
    { id: "files", label: "Pages & files" },
    { id: "settings", label: "Address & access" },
    { id: "messages", label: "Messages", badge: unread },
    { id: "versions", label: "Versions" },
    { id: "checks", label: "Checks", badge: issues.length },
  ];

  return (
    <div className="min-h-screen bg-[#0b0b0c] text-white">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0b0b0c]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-5 py-4">
          <Link
            to="/dashboard"
            className="flex items-center gap-1.5 text-sm text-white/60 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <div className="mx-1 h-4 w-px bg-white/15" />
          <div className="min-w-0">
            <h1 className="truncate text-sm font-medium">{data.project.name}</h1>
            <p className="truncate text-xs text-white/45">
              {data.settings.subdomain}.blackwhole.online
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {viewAction.kind === "live" ? (
              <a href={viewAction.href} target="_blank" rel="noreferrer" className={viewClass}>
                <ExternalLink className="h-3.5 w-3.5" /> View site
              </a>
            ) : (
              <Link
                to={viewAction.to}
                params={{ projectId }}
                search={viewAction.search}
                target="_blank"
                rel="noreferrer"
                className={viewClass}
              >
                <ExternalLink className="h-3.5 w-3.5" /> Preview draft
              </Link>
            )}
            {data.project.published ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-300">
                <Check className="h-3.5 w-3.5" /> Published
              </span>
            ) : (
              <span className="rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs text-amber-300">
                Not published
              </span>
            )}
          </div>
        </div>
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition ${
                tab === t.id ? "bg-white/10 text-white" : "text-white/55 hover:text-white"
              }`}
            >
              {t.label}
              {t.badge ? (
                <span className="rounded-full bg-white/15 px-1.5 text-[10px]">{t.badge}</span>
              ) : null}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-6">
        {tab === "files" && (
          <div className="grid gap-4 md:grid-cols-[240px_1fr]">
            <aside className="rounded-xl border border-white/10 bg-white/[0.03] p-2">
              <div className="flex items-center justify-between px-2 pb-2 text-xs text-white/45">
                <span>{paths.length} files</span>
                <button
                  onClick={onAddFile}
                  disabled={busy === "add"}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-white/10"
                >
                  <Plus className="h-3.5 w-3.5" /> New
                </button>
              </div>
              <ul className="max-h-[60vh] space-y-0.5 overflow-auto">
                {paths.map((path) => (
                  <li key={path}>
                    <button
                      onClick={() => setActivePath(path)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs ${
                        activePath === path ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5"
                      }`}
                    >
                      <FileCode className="h-3.5 w-3.5 shrink-0 opacity-70" />
                      <span className="truncate">{path}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </aside>

            <section className="rounded-xl border border-white/10 bg-white/[0.03]">
              <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
                <span className="truncate text-xs text-white/60">{activePath}</span>
                <div className="ml-auto flex items-center gap-1.5">
                  {activePath !== "/index.html" && (
                    <button
                      onClick={async () => {
                        if (!window.confirm(`Delete ${activePath}?`)) return;
                        await removeFile({ data: { projectId, path: activePath } });
                        await refresh();
                        toast.success("Deleted");
                      }}
                      className="rounded-md p-1.5 text-white/50 hover:bg-white/10 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    onClick={onSave}
                    disabled={!dirty || busy === "save"}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-black disabled:opacity-40"
                  >
                    {busy === "save" ? (
                      <Spinner className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    Save
                  </button>
                </div>
              </div>
              <textarea
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setDirty(true);
                }}
                spellCheck={false}
                className="h-[60vh] w-full resize-none bg-transparent p-3 font-mono text-[12px] leading-relaxed text-white/85 outline-none"
              />
            </section>
          </div>
        )}

        {tab === "settings" && (
          <SettingsPanel
            data={data}
            onSave={async (payload) => {
              setBusy("settings");
              try {
                await saveSettings({ data: { projectId, ...payload } });
                await refresh();
                toast.success("Settings saved");
              } catch (error) {
                toast.error(error instanceof Error ? error.message : "Could not save settings");
              } finally {
                setBusy(null);
              }
            }}
            busy={busy === "settings"}
          />
        )}

        {tab === "messages" && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm text-white/60">
                Everything your site's forms collected. These are real messages from visitors.
              </p>
              {unread > 0 && (
                <button
                  onClick={async () => {
                    await markRead({ data: { projectId } });
                    await refresh();
                  }}
                  className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/80 hover:bg-white/5"
                >
                  Mark all read
                </button>
              )}
            </div>
            {data.submissions.length === 0 && (
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-8 text-center text-sm text-white/50">
                <Mail className="mx-auto mb-2 h-5 w-5 opacity-60" />
                No messages yet. Add <code className="text-white/70">data-bw-form="contact"</code> to a
                form and submissions land here.
              </div>
            )}
            {data.submissions.map((s) => (
              <article
                key={s.id}
                className={`rounded-xl border p-4 ${
                  s.read ? "border-white/10 bg-white/[0.02]" : "border-white/20 bg-white/[0.05]"
                }`}
              >
                <div className="mb-2 flex items-center gap-2 text-xs text-white/45">
                  <span className="rounded bg-white/10 px-1.5 py-0.5">{s.form_name ?? "form"}</span>
                  <span>{new Date(s.created_at).toLocaleString()}</span>
                </div>
                <dl className="grid gap-1 text-sm">
                  {Object.entries(s.payload as Record<string, unknown>).map(([k, v]) => (
                    <div key={k} className="flex gap-2">
                      <dt className="w-28 shrink-0 truncate text-white/45">{k}</dt>
                      <dd className="min-w-0 break-words text-white/85">{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </section>
        )}

        {tab === "versions" && (
          <section className="space-y-2">
            {data.versions.length === 0 && (
              <p className="text-sm text-white/50">No publishes yet.</p>
            )}
            {data.versions.map((v) => (
              <div
                key={v.version}
                className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3"
              >
                <span className="text-sm">Version {v.version}</span>
                <span className="text-xs text-white/45">
                  {new Date(v.created_at).toLocaleString()}
                </span>
                <button
                  onClick={async () => {
                    setBusy(`v${v.version}`);
                    try {
                      await rollback({ data: { projectId, version: v.version } });
                      await refresh();
                      toast.success(`Rolled back to version ${v.version}`);
                    } catch (error) {
                      toast.error(error instanceof Error ? error.message : "Rollback failed");
                    } finally {
                      setBusy(null);
                    }
                  }}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs hover:bg-white/5"
                >
                  {busy === `v${v.version}` ? (
                    <Spinner className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  Restore
                </button>
              </div>
            ))}
          </section>
        )}

        {tab === "checks" && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm text-white/60">
                Every link and button on your site, checked. Nothing dead ships.
              </p>
              <button
                onClick={async () => {
                  setBusy("checks");
                  try {
                    const res = await runChecks({ data: { projectId } });
                    await refresh();
                    toast.success(
                      res.issues.length ? `${res.issues.length} issues found` : "All links work",
                    );
                  } finally {
                    setBusy(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs hover:bg-white/5"
              >
                {busy === "checks" ? (
                  <Spinner className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                Run checks
              </button>
            </div>
            {issues.length === 0 ? (
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-6 text-sm text-emerald-200">
                No broken links or dead buttons.
              </div>
            ) : (
              issues.map((issue, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-100"
                >
                  <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    <code className="text-amber-200">{issue.file}</code> — {issue.reason}:{" "}
                    <code>{issue.target}</code>
                  </span>
                </div>
              ))
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function SettingsPanel({
  data,
  onSave,
  busy,
}: {
  data: ConsoleData;
  busy: boolean;
  onSave: (payload: {
    subdomain?: string;
    access?: "public" | "unlisted" | "password";
    password?: string;
    customDomain?: string | null;
  }) => Promise<void>;
}) {
  const [subdomain, setSubdomain] = useState(data.settings.subdomain);
  const [access, setAccess] = useState(data.settings.access);
  const [password, setPassword] = useState("");
  const [customDomain, setCustomDomain] = useState(data.settings.customDomain ?? "");

  return (
    <div className="grid max-w-2xl gap-5">
      <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-medium">
          <Globe className="h-4 w-4" /> Your address
        </h2>
        <p className="mb-3 text-xs text-white/45">
          True subdomains need one DNS record on blackwhole.online (a wildcard{" "}
          <code className="text-white/70">*.blackwhole.online</code>). Until then your site answers
          at <code className="text-white/70">{data.liveUrl}</code>.
        </p>
        <div className="flex items-center gap-2">
          <input
            value={subdomain}
            onChange={(e) => setSubdomain(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm outline-none focus:border-white/30"
          />
          <span className="text-sm text-white/40">.blackwhole.online</span>
        </div>
        {customDomain && (
          <p className="mt-2 text-xs text-emerald-300/80">Custom domain: {customDomain}</p>
        )}
      </section>

      <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-medium">
          <Lock className="h-4 w-4" /> Who can see it
        </h2>
        <div className="mt-2 grid gap-2">
          {(
            [
              ["public", "Public — anyone with the link, indexed by search engines"],
              ["unlisted", "Unlisted — anyone with the link, but kept out of search"],
              ["password", "Private — visitors must enter a password"],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm hover:bg-white/5"
            >
              <input
                type="radio"
                checked={access === value}
                onChange={() => setAccess(value)}
                className="accent-white"
              />
              {label}
            </label>
          ))}
        </div>
        {access === "password" && (
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={data.settings.hasPassword ? "New password (leave blank to keep)" : "Set a password"}
            className="mt-3 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm outline-none focus:border-white/30"
          />
        )}
      </section>

      <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="mb-1 text-sm font-medium">Custom domain</h2>
        <p className="mb-3 text-xs text-white/45">
          Point an A record at <code className="text-white/70">185.158.133.1</code> and enter the
          domain here.
        </p>
        <input
          value={customDomain}
          onChange={(e) => setCustomDomain(e.target.value)}
          placeholder="www.example.com"
          className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm outline-none focus:border-white/30"
        />
      </section>

      <button
        onClick={() =>
          onSave({
            subdomain,
            access,
            ...(password ? { password } : {}),
            customDomain: customDomain.trim() || null,
          })
        }
        disabled={busy}
        className="inline-flex w-fit items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-black disabled:opacity-50"
      >
        {busy ? <Spinner className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
        Save settings
      </button>
    </div>
  );
}
