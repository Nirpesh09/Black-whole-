import "@/components/workspace/studio-workspace.css";
import { setupChannel } from "@/components/workspace/workspace-connections";
import { isOsBuild } from "@/lib/os-mode";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Users, BarChart3, Database, KeyRound, Rocket, Plug, Search,
  Globe, Lock, ChevronLeft, Check, X, Plus, Trash2,
  Eye, EyeOff, Copy, Crown, Sparkles, LogIn, Zap, CircleCheck, FolderCog, Github, History,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { useSubscription } from "@/hooks/useSubscription";
import {
  listSecrets, addSecret, deleteSecret,
  listConfigs, upsertConfig,
} from "@/lib/project-secrets.functions";
import { listAppUsers } from "@/lib/project-users.functions";
import { getSiteVisitors } from "@/lib/site-analytics.functions";
import {
  getIntegrationStatus, saveIntegrationKey, disconnectIntegration,
} from "@/lib/integration-keys.functions";
import { INTEGRATIONS, type IntegrationDef } from "@/lib/integration-catalog";
import { getProject, renameProject } from "@/lib/projects.functions";
import { supabase } from "@/integrations/supabase/client";
import { HistoryPanel } from "@/components/workspace/HistoryPanel";
import { CustomDomainPanel } from "@/components/workspace/CustomDomainPanel";

export const Route = createFileRoute("/_authenticated/workspace/$projectId_/settings")({
  validateSearch: ({ section, provider }: Record<string, unknown>): { section?: SectionId; provider?: string } => ({
    provider: provider === "render" ? "render" : INTEGRATIONS.find(i => i.id === provider)?.id,
    section: SECTIONS.find((item) => item.id === section)?.id,
  }),
  loader: async ({ params }) => {
    const project = await getProject({ data: { id: params.projectId } });
    if (!project) throw notFound();
    return { project };
  },
  head: () => ({ meta: [
    { title: "Project Settings — Black Whole" },
    { name: "description", content: "Manage users, analytics, integrations, secrets, domains and publishing for your Black Whole project." },
    { property: "og:title", content: "Project Settings — Black Whole" },
    { property: "og:description", content: "Manage users, analytics, integrations, secrets, domains and publishing for your Black Whole project." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ProjectSettingsPage,
});

type SectionId =
  | "users" | "analytics" | "database" | "auth" | "publish"
  | "integrations" | "seo" | "domains" | "secrets" | "general" | "git" | "history";

const SECTIONS: { id: SectionId; label: string; icon: typeof Users }[] = [
  { id: "general", label: "General", icon: FolderCog },
  { id: "git", label: "GitHub", icon: Github },
  { id: "history", label: "Version history", icon: History },
  { id: "users", label: "Users", icon: Users },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "database", label: "Database", icon: Database },
  { id: "auth", label: "Authentication", icon: LogIn },
  { id: "publish", label: "Publish", icon: Rocket },
  { id: "integrations", label: "Integrations", icon: Plug },
  { id: "seo", label: "SEO", icon: Search },
  { id: "domains", label: "Domains", icon: Globe },
  { id: "secrets", label: "Secrets", icon: KeyRound },
];

function ProjectSettingsPage() {
  const { projectId } = Route.useParams();
  const { section = "general", provider } = Route.useSearch();
  const { project: initialProject } = Route.useLoaderData();
  const { data: project } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject({ data: { id: projectId } }),
    initialData: initialProject,
  });
  const { data: me } = useMe();
  const isProjectOwner = !!project && me?.userId === project.user_id;
  const [filter, setFilter] = useState("");
  const sections = SECTIONS.filter((item) =>
    item.label.toLowerCase().includes(filter.trim().toLowerCase()),
  );

  return (
    <div className={`min-h-screen bg-[#0a0a0c] text-white ${isOsBuild(project?.prompt ?? "") ? "" : "ink ink-settings"}`}>
      <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
        {provider ? <button type="button" onClick={() => {
          const channel = setupChannel(projectId);
          channel?.postMessage(provider);
          channel?.close();
          window.close();
          window.setTimeout(() => window.location.assign("/workspace/" + encodeURIComponent(projectId)), 200);
        }} className="flex items-center gap-1.5">
          <ChevronLeft size={16} /> Return to agent
        </button> : <Link
          to="/workspace/$projectId"
          params={{ projectId }}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-zinc-400 hover:bg-white/5 hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" /> Back to workspace
        </Link>}
        <h1 className="text-base font-semibold">Project settings</h1>
      </header>
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
        <nav aria-label="Project settings sections" className="w-full shrink-0 lg:w-56">
          <div className="relative mb-3">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-500" />
            <Input
              type="search"
              aria-label="Find a project setting"
              placeholder="Find a setting"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className="border-white/10 bg-white/5 pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
            {sections.map((item) => (
              <Link
                key={item.id}
                to="/workspace/$projectId/settings"
                params={{ projectId }}
                search={{ section: item.id }}
                aria-current={section === item.id ? "page" : undefined}
                className={`flex min-w-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition ${
                  section === item.id
                    ? "bg-white/10 font-medium text-white"
                    : "text-zinc-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                <item.icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            ))}
          </div>
          {!sections.length && (
            <p role="status" className="px-3 py-2 text-sm text-zinc-400">No settings match your search.</p>
          )}
        </nav>
        <main key={section} className="min-w-0 flex-1">
          {section === "general" && project && (
            <GeneralSection key={projectId} project={project} canRename={isProjectOwner} />
          )}
          {section === "git" && (
            <div>
              <SectionHead title="GitHub" desc="Link a repository, sync files, and manage pull requests." />
              <p className="mb-3 text-sm text-zinc-300">
                {project?.github_repo ?? "No repository linked"}
              </p>
              <Button asChild variant="outline">
                <Link to="/workspace/$projectId" params={{ projectId }} search={{ panel: "github" }}>
                  <Github className="h-4 w-4" /> Open GitHub controls
                </Link>
              </Button>
            </div>
          )}
          {section === "history" && (
            <div>
              <SectionHead title="Version history" desc="Review checkpoints and restore an earlier version." />
              <HistoryPanel key={projectId} projectId={projectId} />
            </div>
          )}
          {section === "users" && <UsersSection projectId={projectId} />}
          {section === "analytics" && <AnalyticsSection projectId={projectId} />}
          {section === "database" && <DatabaseSection projectId={projectId} />}
          {section === "auth" && <AuthSection projectId={projectId} />}
          {section === "publish" && (
            <PublishSection key={projectId} projectId={projectId} canPublish={isProjectOwner && !!project?.preview_html} />
          )}
          {section === "integrations" && <IntegrationsSection />}
          {section === "seo" && <SeoSection projectId={projectId} />}
          {section === "domains" && <DomainsSection projectId={projectId} />}
          {section === "secrets" && <SecretsSection projectId={projectId} />}
        </main>
      </div>
    </div>
  );
}

/** Ask the normal agent to do something for this project (background run). */
async function askAgent(projectId: string, prompt: string): Promise<boolean> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return false;
    const res = await fetch("/api/agent-background", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        projectId,
        normalBuilder: true,
        messages: [{ role: "user", parts: [{ type: "text", text: prompt }] }],
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return true;
  } catch {
    return false;
  }
}

function SectionHead({ title, desc }: { title: string; desc: string }) {
  return (
    <div className="mb-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-zinc-500">{desc}</p>
    </div>
  );
}

function GeneralSection({
  project, canRename,
}: {
  project: NonNullable<Awaited<ReturnType<typeof getProject>>>;
  canRename: boolean;
}) {
  const qc = useQueryClient();
  const renameFn = useServerFn(renameProject);
  const [draft, setDraft] = useState<string | null>(null);
  const name = draft ?? project.name;
  const normalizedName = name.trim();
  const rename = useMutation({
    mutationFn: () => renameFn({ data: { projectId: project.id, name: normalizedName } }),
    onSuccess: (updated) => {
      qc.setQueryData<typeof project>(["project", project.id], (current) =>
        current ? { ...current, name: updated.name } : current,
      );
      void qc.invalidateQueries({ queryKey: ["project", project.id] });
      void qc.invalidateQueries({ queryKey: ["projects"] });
      setDraft(null);
      toast.success("Project name saved.");
    },
    onError: (error) => toast.error(error.message),
  });
  const canSave = canRename && !!normalizedName && normalizedName !== project.name && !rename.isPending;

  return (
    <div>
      <SectionHead title="General" desc="Manage how this project appears in your workspace." />
      <form
        className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSave) rename.mutate();
        }}
      >
        <label htmlFor="project-display-name" className="block text-sm font-medium">Project name</label>
        <Input
          id="project-display-name"
          value={name}
          onChange={(event) => setDraft(event.target.value)}
          readOnly={!canRename || rename.isPending}
          maxLength={60}
          required
          className="max-w-md border-white/10 bg-white/5"
        />
        <p className="text-xs text-zinc-400">
          {canRename ? "This name appears in the workspace and project list." : "The project owner can edit this name."}
        </p>
        {canRename && (
          <Button type="submit" size="sm" disabled={!canSave}>
            {rename.isPending ? "Saving…" : "Save name"}
          </Button>
        )}
      </form>
    </div>
  );
}

// ─── Users ──────────────────────────────────────────────────────────────────
function UsersSection({ projectId }: { projectId: string }) {
  const listFn = useServerFn(listAppUsers);
  const { data, isLoading } = useQuery({
    queryKey: ["app-users", projectId],
    queryFn: () => listFn({ data: { projectId } }),
  });
  const users = (data as any)?.users ?? [];
  const connected = (data as any)?.connected ?? false;

  return (
    <div>
      <SectionHead title="Users" desc="Everyone who signed up on your app — live." />
      {isLoading ? (
        <Spinner className="h-5 w-5 animate-spin text-zinc-500" />
      ) : !connected ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 text-center">
          <Users className="mx-auto h-8 w-8 text-zinc-600" />
          <p className="mt-3 text-sm font-medium text-zinc-300">No database connected</p>
          <p className="mt-1 text-xs text-zinc-500">Connect a database to see your app's users here, live.</p>
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 text-center">
          <p className="text-sm text-zinc-400">No users yet. They'll appear here the moment someone signs up.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-white/10">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.03] text-left text-xs text-zinc-500">
                <th className="px-4 py-2.5 font-medium">Email</th>
                <th className="px-4 py-2.5 font-medium">Signed up</th>
                <th className="px-4 py-2.5 font-medium">Last sign-in</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u: any) => (
                <tr key={u.id} className="border-b border-white/5 last:border-0">
                  <td className="px-4 py-2.5 text-zinc-200">{u.email ?? <span className="text-zinc-600">—</span>}</td>
                  <td className="px-4 py-2.5 text-zinc-500">{new Date(u.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-2.5 text-zinc-500">
                    {u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleDateString() : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-zinc-600">{users.length} user{users.length === 1 ? "" : "s"}</p>
    </div>
  );
}

// ─── Analytics ──────────────────────────────────────────────────────────────
function AnalyticsSection({ projectId }: { projectId: string }) {
  const fn = useServerFn(getSiteVisitors);
  const { data, isLoading } = useQuery({
    queryKey: ["site-visitors", projectId],
    queryFn: () => fn({ data: { projectId } }),
  });
  const v = (data as any) ?? { total: 0, last7Days: 0, topPages: [] };

  return (
    <div>
      <SectionHead title="Analytics" desc="Real visits to your published site." />
      {isLoading ? (
        <Spinner className="h-5 w-5 animate-spin text-zinc-500" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <p className="text-xs text-zinc-500">Total visits</p>
              <p className="mt-1 text-2xl font-semibold">{v.total}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <p className="text-xs text-zinc-500">Last 7 days</p>
              <p className="mt-1 text-2xl font-semibold">{v.last7Days}</p>
            </div>
          </div>
          <h3 className="mb-2 mt-6 text-sm font-medium text-zinc-300">Top pages</h3>
          {v.topPages.length === 0 ? (
            <p className="text-sm text-zinc-600">No page views recorded yet.</p>
          ) : (
            <div className="space-y-1.5">
              {v.topPages.map((p: any) => (
                <div key={p.path} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5">
                  <span className="font-mono text-xs text-zinc-300">{p.path}</span>
                  <span className="text-xs text-zinc-500">{p.views} views</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─── Database ───────────────────────────────────────────────────────────────
function DatabaseSection({ projectId }: { projectId: string }) {
  const listSecretsFn = useServerFn(listSecrets);
  const addSecretFn = useServerFn(addSecret);
  const listConfigsFn = useServerFn(listConfigs);
  const upsertConfigFn = useServerFn(upsertConfig);
  const qc = useQueryClient();

  const [showSb, setShowSb] = useState(Route.useSearch().provider === "supabase");
  const [sbUrl, setSbUrl] = useState("");
  const [sbAnon, setSbAnon] = useState("");
  const [sbService, setSbService] = useState("");
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);

  const { data: secretsData } = useQuery({
    queryKey: ["project-secrets", projectId],
    queryFn: () => listSecretsFn({ data: { projectId } }),
  });
  const { data: configsData } = useQuery({
    queryKey: ["project-configs", projectId],
    queryFn: () => listConfigsFn({ data: { projectId } }),
  });
  const secretKeys = new Set(((secretsData as any)?.secrets ?? []).map((s: any) => s.key));
  const configMap = new Map<string, string>(((configsData as any)?.configs ?? []).map((c: { key: string; value: string }) => [c.key, c.value]));
  const provider = configMap.get("DB_PROVIDER") ?? null;
  const sbUrlSaved = configMap.get("SUPABASE_URL") ?? null;
  const sbConnected = !!sbUrlSaved && secretKeys.has("SUPABASE_ANON_KEY");
  const bhCreated = provider === "blackhole";

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["project-secrets", projectId] });
    qc.invalidateQueries({ queryKey: ["project-configs", projectId] });
    qc.invalidateQueries({ queryKey: ["app-users", projectId] });
  };

  /** One-click Black Hole database: the agent scaffolds the app's tables. */
  const createBlackHoleDb = async () => {
    setCreating(true);
    try {
      await upsertConfigFn({ data: { projectId, key: "DB_PROVIDER", value: "blackhole" } });
      const ok = await askAgent(
        projectId,
        "Set up the Black Hole managed database for this app: create the Postgres tables this app needs (users/profile data, app content, and anything the app's features require), with row-level security so each user only sees their own rows. Report which tables you created.",
      );
      invalidate();
      toast.success(ok ? "Black Hole database provisioning started — the agent is creating your tables." : "Saved. Ask the agent in chat to create your tables.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not provision");
    } finally {
      setCreating(false);
    }
  };

  const connectSupabase = async () => {
    const url = sbUrl.trim().replace(/\/+$/, "");
    if (!url || !sbAnon.trim()) return toast.error("Enter the Supabase URL and anon key");
    setBusy(true);
    try {
      const res = await fetch(`${url}/rest/v1/`, {
        headers: { apikey: sbAnon.trim(), Authorization: `Bearer ${sbAnon.trim()}` },
      });
      if (res.status !== 200) {
        toast.error("Connection failed — check the URL and anon key");
        return;
      }
      await upsertConfigFn({ data: { projectId, key: "SUPABASE_URL", value: url } });
      await upsertConfigFn({ data: { projectId, key: "DB_PROVIDER", value: "supabase" } });
      await addSecretFn({ data: { projectId, key: "SUPABASE_ANON_KEY", value: sbAnon.trim() } });
      if (sbService.trim()) {
        await addSecretFn({ data: { projectId, key: "SUPABASE_SERVICE_KEY", value: sbService.trim() } });
      }
      invalidate();
      setShowSb(false);
      setSbUrl(""); setSbAnon(""); setSbService("");
      toast.success("Supabase connected");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to connect");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <SectionHead title="Database" desc="Where your app's data lives. The agent can read and modify it once connected." />
      <div className="grid gap-3 sm:grid-cols-2">
        {/* Black Hole — recommended */}
        <div className="relative rounded-xl border-2 border-white bg-white/[0.04] p-4">
          <span className="absolute -top-2.5 left-3 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-black">
            Recommended
          </span>
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            <h3 className="font-semibold">Black Hole</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Managed Postgres for your app — one click and the agent builds your tables, auth-ready, with row-level security. Billed with your Black Whole plan.
          </p>
          <div className="mt-4">
            {bhCreated ? (
              <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                <CircleCheck className="h-4 w-4" /> Database active
              </span>
            ) : (
              <Button size="sm" onClick={() => void createBlackHoleDb()} disabled={creating} className="bg-white text-black hover:bg-zinc-200">
                {creating ? <Spinner className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                {creating ? "Creating…" : "Create database"}
              </Button>
            )}
          </div>
        </div>
        {/* Supabase */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-emerald-300" />
            <h3 className="font-semibold">Supabase</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Connect your own Supabase project in one click — paste the URL and keys once.
          </p>
          <div className="mt-4">
            {sbConnected ? (
              <div>
                <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                  <CircleCheck className="h-4 w-4" /> Connected
                </span>
                <p className="mt-1.5 truncate font-mono text-[11px] text-zinc-500">{sbUrlSaved}</p>
              </div>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setShowSb(true)}>
                <Plug className="h-3.5 w-3.5" /> Connect Supabase
              </Button>
            )}
          </div>
        </div>
      </div>

      {showSb && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4" onClick={() => setShowSb(false)}>
          <div className="w-full max-w-sm rounded-xl border border-white/10 bg-[#141417] p-5" onClick={(e) => e.stopPropagation()}>
            <h4 className="text-sm font-semibold">Connect Supabase</h4>
            <p className="mt-1 text-[11px] text-zinc-500">Supabase project → Settings → API.</p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="text-[11px] font-medium text-zinc-300">Project URL</label>
                <Input value={sbUrl} onChange={(e) => setSbUrl(e.target.value)} placeholder="https://xyz.supabase.co" className="mt-1 bg-white/5 font-mono text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-300">Anon key</label>
                <Input value={sbAnon} onChange={(e) => setSbAnon(e.target.value)} placeholder="eyJhbGciOi…" type="password" className="mt-1 bg-white/5 font-mono text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-300">Service role key <span className="text-zinc-600">(for listing app users)</span></label>
                <Input value={sbService} onChange={(e) => setSbService(e.target.value)} placeholder="eyJhbGciOi…" type="password" className="mt-1 bg-white/5 font-mono text-xs" />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setShowSb(false)} disabled={busy}>Cancel</Button>
              <Button size="sm" onClick={() => void connectSupabase()} disabled={busy}>
                {busy && <Spinner className="h-3.5 w-3.5 animate-spin" />} Connect
              </Button>
            </div>
          </div>
        </div>
      )}
      <p className="mt-4 text-[11px] text-zinc-600">
        Once connected, tell the agent things like "add a todos table" or "show me the users table" — it modifies the database directly.
      </p>
    </div>
  );
}

// ─── Authentication ─────────────────────────────────────────────────────────
const AUTH_PROVIDERS = [
  { id: "google", name: "Google", desc: "Sign in with Google", secrets: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"] },
  { id: "github", name: "GitHub", desc: "Sign in with GitHub", secrets: ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"] },
  { id: "email", name: "Email", desc: "Magic link / passwordless email", secrets: ["RESEND_API_KEY"] },
] as const;

function AuthSection({ projectId }: { projectId: string }) {
  const listSecretsFn = useServerFn(listSecrets);
  const addSecretFn = useServerFn(addSecret);
  const qc = useQueryClient();
  const [setupFor, setSetupFor] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const { data: secretsData } = useQuery({
    queryKey: ["project-secrets", projectId],
    queryFn: () => listSecretsFn({ data: { projectId } }),
  });
  const secretKeys = new Set(((secretsData as any)?.secrets ?? []).map((s: any) => s.key));
  const active = AUTH_PROVIDERS.find((p) => p.id === setupFor);

  const saveSecrets = async (wireWithAgent: boolean) => {
    if (!active) return;
    const entries = active.secrets.map((k) => [k, (values[k] ?? "").trim()] as const);
    if (entries.some(([, v]) => !v)) return toast.error("Fill in all the boxes");
    setSaving(true);
    try {
      for (const [k, v] of entries) {
        await addSecretFn({ data: { projectId, key: k, value: v } });
      }
      qc.invalidateQueries({ queryKey: ["project-secrets", projectId] });
      setSetupFor(null);
      setValues({});
      toast.success(`${active.name} keys saved`);
      if (wireWithAgent) {
        const ok = await askAgent(
          projectId,
          `Wire up ${active.name} sign-in for this app. The ${active.secrets.join(" and ")} are saved in the project's secrets — read them from the environment and add a working "${active.name}" sign-in button to the app's login screen. Test that the button appears.`,
        );
        toast.success(ok ? "Agent is wiring up the sign-in." : "Keys saved — ask the agent in chat to wire it up.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <SectionHead title="Authentication" desc="How your app's users sign in. Keys are stored encrypted; the agent wires them into your app." />
      <div className="space-y-2.5">
        {AUTH_PROVIDERS.map((p) => {
          const configured = p.secrets.every((k) => secretKeys.has(k));
          return (
            <div key={p.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3.5">
              <div>
                <p className="text-sm font-medium">{p.name}</p>
                <p className="text-xs text-zinc-500">{p.desc}</p>
              </div>
              {configured ? (
                <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                  <CircleCheck className="h-4 w-4" /> Set up
                </span>
              ) : (
                <Button size="sm" variant="outline" onClick={() => { setSetupFor(p.id); setValues({}); }}>
                  Set up
                </Button>
              )}
            </div>
          );
        })}
      </div>

      {active && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4" onClick={() => setSetupFor(null)}>
          <div className="w-full max-w-sm rounded-xl border border-white/10 bg-[#141417] p-5" onClick={(e) => e.stopPropagation()}>
            <h4 className="text-sm font-semibold">Set up {active.name} sign-in</h4>
            <p className="mt-1 text-[11px] text-zinc-500">Paste each value in its box — stored encrypted, never shown again.</p>
            <div className="mt-4 space-y-3">
              {active.secrets.map((k) => (
                <div key={k}>
                  <label className="font-mono text-[11px] font-medium text-zinc-300">{k}</label>
                  <div className="relative mt-1">
                    <Input
                      value={values[k] ?? ""}
                      onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
                      type={show[k] ? "text" : "password"}
                      placeholder="Paste here"
                      className="bg-white/5 pr-10 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShow((s) => ({ ...s, [k]: !s[k] }))}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                    >
                      {show[k] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setSetupFor(null)} disabled={saving}>Cancel</Button>
              <Button size="sm" variant="outline" onClick={() => void saveSecrets(false)} disabled={saving}>
                Save only
              </Button>
              <Button size="sm" onClick={() => void saveSecrets(true)} disabled={saving}>
                {saving && <Spinner className="h-3.5 w-3.5 animate-spin" />}
                <Sparkles className="h-3.5 w-3.5" /> Save & wire up
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Publish ────────────────────────────────────────────────────────────────
function PublishSection({ projectId, canPublish }: { projectId: string; canPublish: boolean }) {
  const listFn = useServerFn(listConfigs);
  const upsertFn = useServerFn(upsertConfig);
  const qc = useQueryClient();
  const configs = useQuery({
    queryKey: ["project-configs", projectId],
    queryFn: () => listFn({ data: { projectId } }),
  });
  const visibility = configs.data?.configs.find((config) => config.key === "VISIBILITY")?.value === "unlisted"
    ? "unlisted"
    : "public";
  const saveVisibility = useMutation({
    mutationFn: (value: "public" | "unlisted") =>
      upsertFn({ data: { projectId, key: "VISIBILITY", value } }),
    onSuccess: async (_, value) => {
      await qc.invalidateQueries({ queryKey: ["project-configs", projectId] });
      toast.success(value === "public"
        ? "Public — listed in the showcase once published."
        : "Unlisted — hidden from the showcase, reachable by link.");
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <div>
      <SectionHead title="Publish" desc="Control how your site goes live." />
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <p className="text-sm font-medium">Visibility</p>
        {configs.isError && (
          <p role="alert" className="mt-2 text-sm text-red-300">Could not load the current visibility.</p>
        )}
        <div className="mt-3 flex gap-2">
          {(["public", "unlisted"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => saveVisibility.mutate(v)}
              disabled={!configs.isSuccess || saveVisibility.isPending || v === visibility}
              aria-pressed={v === visibility}
              className={`rounded-lg border px-4 py-2 text-sm capitalize transition ${
                visibility === v ? "border-white bg-white/10 text-white" : "border-white/10 text-zinc-400 hover:border-white/25"
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <p className="text-sm font-medium">Publish a build</p>
        <p className="mt-1 text-xs text-zinc-400">Open the workspace publishing dialog to review the address and release the latest build.</p>
        {canPublish ? (
          <Button size="sm" className="mt-3" asChild>
            <Link to="/workspace/$projectId" params={{ projectId }} search={{ panel: "publish" }}>
              <Rocket className="h-3.5 w-3.5" /> Open publishing
            </Link>
          </Button>
        ) : (
          <p className="mt-3 text-xs text-zinc-400">An owner can publish once a build is available.</p>
        )}
      </div>
    </div>
  );
}

// ─── Integrations ───────────────────────────────────────────────────────────
function IntegrationsSection() {
  const statusFn = useServerFn(getIntegrationStatus);
  const saveFn = useServerFn(saveIntegrationKey);
  const delFn = useServerFn(disconnectIntegration);
  const qc = useQueryClient();
  const { provider } = Route.useSearch();
  const [connectFor, setConnectFor] = useState<IntegrationDef | null>(() =>
    INTEGRATIONS.find(i => i.id === provider && i.kind === "api_key") ?? null,
  );
  const [key, setKey] = useState("");
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState("");

  const { data: status } = useQuery({
    queryKey: ["integration-status"],
    queryFn: () => statusFn(),
  });
  const st = (status as any) ?? {};

  const items = INTEGRATIONS.filter(
    (i) => !q || i.name.toLowerCase().includes(q.toLowerCase()) || i.desc.toLowerCase().includes(q.toLowerCase()),
  );
  const cats = [...new Set(items.map((i) => i.category))];

  const doConnect = async () => {
    if (!connectFor || key.trim().length < 8) return toast.error("Paste a valid key");
    setSaving(true);
    try {
      const r = (await saveFn({ data: { provider: connectFor.id, key: key.trim(), label: label.trim() || null } })) as any;
      if (!r?.ok) throw new Error(r?.error ?? "Could not save");
      qc.invalidateQueries({ queryKey: ["integration-status"] });
      setConnectFor(null); setKey(""); setLabel("");
      toast.success(`${connectFor.name} connected`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not connect");
    } finally {
      setSaving(false);
    }
  };

  const doDisconnect = async (id: string, name: string) => {
    if (!confirm(`Disconnect ${name}?`)) return;
    await delFn({ data: { provider: id } });
    qc.invalidateQueries({ queryKey: ["integration-status"] });
    toast.success(`${name} disconnected`);
  };

  return (
    <div>
      <SectionHead title="Integrations" desc="Manage services connected to your Black Whole account. Keys are encrypted." />
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search integrations…" className="mb-5 bg-white/5" />
      {cats.map((cat) => (
        <div key={cat} className="mb-6">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">{cat}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {items.filter((i) => i.category === cat).map((i) => {
              const s = st[i.id] as { connected: boolean } | undefined;
              const connected = !!s?.connected;
              return (
                <div key={i.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-sm font-medium">
                      {i.name}
                      {connected && <CircleCheck className="h-3.5 w-3.5 text-emerald-400" />}
                    </p>
                    <p className="truncate text-xs text-zinc-500">{i.desc}</p>
                  </div>
                  {connected ? (
                    <Button size="sm" variant="ghost" onClick={() => void doDisconnect(i.id, i.name)}>Remove</Button>
                  ) : i.kind === "oauth_live" ? (
                    <span className="max-w-44 text-right text-[11px] leading-snug text-zinc-500">
                      Connect from agent chat — ask the agent to connect {i.name}.
                    </span>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => { setConnectFor(i); setKey(""); setLabel(""); }}>
                      Connect
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {connectFor && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4" onClick={() => setConnectFor(null)}>
          <div className="w-full max-w-sm rounded-xl border border-white/10 bg-[#141417] p-5" onClick={(e) => e.stopPropagation()}>
            <h4 className="text-sm font-semibold">Connect {connectFor.name}</h4>
            <p className="mt-1 text-[11px] text-zinc-500">{connectFor.keyHint ?? "Paste your API key — stored encrypted."}</p>
            {connectFor.keyUrl && (
              <a href={connectFor.keyUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[11px] text-zinc-400 underline">
                Where do I find this?
              </a>
            )}
            <div className="mt-4 space-y-3">
              <div>
                <label className="text-[11px] font-medium text-zinc-300">API key</label>
                <Input value={key} onChange={(e) => setKey(e.target.value)} type="password" placeholder="Paste here" className="mt-1 bg-white/5 font-mono text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-300">Label <span className="text-zinc-600">(optional)</span></label>
                <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Production" className="mt-1 bg-white/5 text-xs" />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setConnectFor(null)} disabled={saving}>Cancel</Button>
              <Button size="sm" onClick={() => void doConnect()} disabled={saving}>
                {saving && <Spinner className="h-3.5 w-3.5 animate-spin" />} Connect
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── SEO ────────────────────────────────────────────────────────────────────
function SeoSection({ projectId }: { projectId: string }) {
  const [working, setWorking] = useState(false);

  const improve = async () => {
    setWorking(true);
    const ok = await askAgent(
      projectId,
      "Audit this app's SEO end to end: check the title, meta description, Open Graph tags, canonical URL, sitemap, robots.txt, heading structure, image alt text, and page speed issues. Fix everything you find, then report what you improved.",
    );
    setWorking(false);
    toast.success(ok ? "Agent is auditing and improving your SEO." : "Could not reach the agent — try from the workspace chat.");
  };

  return (
    <div>
      <SectionHead title="SEO" desc="One click — the agent audits and improves your app's search ranking." />
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 text-center">
        <Search className="mx-auto h-8 w-8 text-zinc-600" />
        <p className="mt-3 text-sm font-medium text-zinc-200">SEO audit & fix</p>
        <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500">
          Titles, meta tags, sitemap, headings, alt text, social previews — the agent checks it all and fixes what it finds.
        </p>
        <Button className="mt-4" onClick={() => void improve()} disabled={working}>
          {working ? <Spinner className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {working ? "Starting…" : "Improve my SEO"}
        </Button>
      </div>
    </div>
  );
}

// ─── Domains ────────────────────────────────────────────────────────────────
function DomainsSection({ projectId }: { projectId: string }) {
  const { data: me } = useMe();
  const sub = useSubscription();
  const plan = ((sub as any)?.plan ?? (me as any)?.plan ?? "free") as string;
  const isPremium = plan === "premium" || plan === "pro";

  const listFn = useServerFn(listConfigs);
  const upsertFn = useServerFn(upsertConfig);
  const qc = useQueryClient();
  const [domain, setDomain] = useState("");
  const [saving, setSaving] = useState(false);

  const { data } = useQuery({
    queryKey: ["project-configs", projectId],
    queryFn: () => listFn({ data: { projectId } }),
  });
  const configs = ((data as any)?.configs ?? []) as { key: string; value: string }[];
  const saved = configs.find((c) => c.key === "CUSTOM_DOMAIN")?.value ?? "";

  useEffect(() => {
    if (saved) setDomain(saved);
  }, [data]);

  const save = async () => {
    const d = domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!d || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) return toast.error("Enter a domain like www.example.com");
    setSaving(true);
    try {
      await upsertFn({ data: { projectId, key: "CUSTOM_DOMAIN", value: d } });
      qc.invalidateQueries({ queryKey: ["project-configs", projectId] });
      toast.success("Domain saved. Point its DNS at your published URL.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <SectionHead title="Domains" desc="Point your own domain at this app." />
      {!isPremium ? (
        <div className="rounded-xl border border-yellow-500/25 bg-yellow-500/[0.06] p-6 text-center">
          <Crown className="mx-auto h-8 w-8 text-yellow-400" />
          <p className="mt-3 text-sm font-semibold text-yellow-200">Premium required</p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-400">
            Custom domains are a Premium feature. Upgrade to point your own domain at this app.
          </p>
          <Link to="/pricing">
            <Button size="sm" className="mt-4 bg-yellow-400 text-black hover:bg-yellow-300">
              <Crown className="h-3.5 w-3.5" /> See Premium
            </Button>
          </Link>
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <CustomDomainPanel projectId={projectId} />
        </div>
      )}
    </div>
  );
}

// ─── Secrets ────────────────────────────────────────────────────────────────
function SecretsSection({ projectId }: { projectId: string }) {
  const listFn = useServerFn(listSecrets);
  const addFn = useServerFn(addSecret);
  const delFn = useServerFn(deleteSecret);
  const qc = useQueryClient();
  const [k, setK] = useState(Route.useSearch().provider === "render" ? "RENDER_API_KEY" : "");
  const [v, setV] = useState("");
  const [showV, setShowV] = useState(false);
  const [saving, setSaving] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["project-secrets", projectId],
    queryFn: () => listFn({ data: { projectId } }),
  });
  const secrets = ((data as any)?.secrets ?? []) as { id: string; key: string; updated_at: string }[];

  const add = async () => {
    const key = k.trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) return toast.error("Key must be a valid env name");
    if (!v) return toast.error("Enter a value");
    setSaving(true);
    try {
      await addFn({ data: { projectId, key, value: v } });
      qc.invalidateQueries({ queryKey: ["project-secrets", projectId] });
      setK(""); setV("");
      toast.success("Secret saved — encrypted.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const del = async (id: string, key: string) => {
    if (!confirm(`Delete secret ${key}?`)) return;
    await delFn({ data: { id } });
    qc.invalidateQueries({ queryKey: ["project-secrets", projectId] });
    toast.success("Deleted");
  };

  return (
    <div>
      <SectionHead title="Secrets" desc="Environment secrets for your app — encrypted at rest. When the agent asks for a secret, add it here." />
      <div className="flex gap-2">
        <Input value={k} onChange={(e) => setK(e.target.value)} placeholder="SECRET_NAME" className="bg-white/5 font-mono text-xs" />
        <div className="relative flex-1">
          <Input value={v} onChange={(e) => setV(e.target.value)} type={showV ? "text" : "password"} placeholder="Value" className="bg-white/5 pr-10 font-mono text-xs" />
          <button type="button" onClick={() => setShowV((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white">
            {showV ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <Button size="sm" onClick={() => void add()} disabled={saving}>
          {saving ? <Spinner className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
        </Button>
      </div>
      <div className="mt-4 space-y-1.5">
        {isLoading ? (
          <Spinner className="h-5 w-5 animate-spin text-zinc-500" />
        ) : secrets.length === 0 ? (
          <p className="text-sm text-zinc-600">No secrets yet.</p>
        ) : (
          secrets.map((s) => (
            <div key={s.id} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5">
              <span className="font-mono text-xs text-zinc-200">{s.key}</span>
              <button onClick={() => void del(s.id, s.key)} className="text-zinc-600 hover:text-red-400" aria-label={`Delete ${s.key}`}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
