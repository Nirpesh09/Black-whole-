import { ProjectInstructions } from "@/components/workspace/ProjectInstructions";
import "@/components/workspace/workspace-studio.css";
import { SkillsPanel } from "@/components/workspace/SkillsPanel";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Users, BarChart3, Database, KeyRound, Rocket, Plug, Search,
  Globe, Lock, ChevronLeft, Loader2, Check, X, Plus, Trash2,
  Eye, EyeOff, Copy, Crown, Sparkles, LogIn, Zap, CircleCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { useSubscription } from "@/hooks/useSubscription";
import {
  listSecrets, addSecret, deleteSecret,
  listConfigs, upsertConfig, deleteConfig,
} from "@/lib/project-secrets.functions";
import { listAppUsers } from "@/lib/project-users.functions";
import { getSiteVisitors } from "@/lib/site-analytics.functions";
import {
  getIntegrationStatus, saveIntegrationKey, disconnectIntegration,
} from "@/lib/integration-keys.functions";
import { INTEGRATIONS, type IntegrationDef } from "@/lib/integration-catalog";

export const Route = createFileRoute("/_authenticated/workspace/$projectId_/settings")({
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
  | "instructions" | "skills" | "users" | "analytics" | "database" | "auth" | "publish"
  | "integrations" | "seo" | "domains" | "secrets";

const SECTIONS: { id: SectionId; label: string; icon: typeof Users }[] = [
  { id: "instructions", label: "Instructions", icon: Sparkles },
  { id: "skills", label: "Agent skills", icon: Sparkles },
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
  const [section, setSection] = useState<SectionId>("users");
  const navigate = useNavigate();

  return (
    <div className="studio-settings min-h-screen bg-[#0a0a0c] text-white">
      <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
        <Link
          to="/workspace/$projectId"
          params={{ projectId }}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-zinc-400 hover:bg-white/5 hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" /> Back to workspace
        </Link>
        <h1 className="text-base font-semibold">Project settings</h1>
      </header>
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
        <nav className="w-full shrink-0 lg:w-56">
          <div className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                onClick={() => setSection(s.id)}
                aria-current={section === s.id ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition ${
                  section === s.id
                    ? "bg-white/10 font-medium text-white"
                    : "text-zinc-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                <s.icon className="h-4 w-4" />
                {s.label}
              </button>
            ))}
          </div>
        </nav>
        <main className="min-w-0 flex-1">
          {section === "instructions" && <ProjectInstructions key={projectId} projectId={projectId} />}
          {section === "skills" && <SkillsPanel />}
          {section === "users" && <UsersSection projectId={projectId} />}
          {section === "analytics" && <AnalyticsSection projectId={projectId} />}
          {section === "database" && <DatabaseSection projectId={projectId} />}
          {section === "auth" && <AuthSection projectId={projectId} />}
          {section === "publish" && <PublishSection projectId={projectId} />}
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
    const res = await fetch("/api/agent-background", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId,
        messages: [{ role: "user", content: prompt }],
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
        <Loader2 className="h-5 w-5 animate-spin text-zinc-500" />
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
        <Loader2 className="h-5 w-5 animate-spin text-zinc-500" />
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

  const [showSb, setShowSb] = useState(false);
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
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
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
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Connect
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
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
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
function PublishSection({ projectId }: { projectId: string }) {
  const listFn = useServerFn(listConfigs);
  const upsertFn = useServerFn(upsertConfig);
  const qc = useQueryClient();
  const [visibility, setVisibility] = useState<"public" | "unlisted">("public");
  const [saving, setSaving] = useState(false);

  const { data } = useQuery({
    queryKey: ["project-configs", projectId],
    queryFn: () => listFn({ data: { projectId } }),
  });
  const configs = ((data as any)?.configs ?? []) as { key: string; value: string }[];

  useEffect(() => {
    const v = configs.find((c) => c.key === "VISIBILITY")?.value;
    if (v === "unlisted" || v === "public") setVisibility(v);
  }, [data]);

  const saveVisibility = async (v: "public" | "unlisted") => {
    setVisibility(v);
    setSaving(true);
    try {
      await upsertFn({ data: { projectId, key: "VISIBILITY", value: v } });
      qc.invalidateQueries({ queryKey: ["project-configs", projectId] });
      toast.success(v === "public" ? "Public — listed in the showcase once published." : "Unlisted — hidden from the showcase, reachable by link.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <SectionHead title="Publish" desc="Control how your site goes live." />
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <p className="text-sm font-medium">Visibility</p>
        <div className="mt-3 flex gap-2">
          {(["public", "unlisted"] as const).map((v) => (
            <button
              key={v}
              onClick={() => void saveVisibility(v)}
              disabled={saving}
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
        <p className="text-sm font-medium">Republish</p>
        <p className="mt-1 text-xs text-zinc-500">Push the latest build live to the same address.</p>
        <Button
          size="sm"
          className="mt-3"
          onClick={() => {
            void askAgent(projectId, "Republish this app to its live address now and confirm the live URL.").then((ok) =>
              toast.success(ok ? "Agent is republishing your app." : "Could not reach the agent — try from the workspace chat."),
            );
          }}
        >
          <Rocket className="h-3.5 w-3.5" /> Publish now
        </Button>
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
  const [connectFor, setConnectFor] = useState<IntegrationDef | null>(null);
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
      <SectionHead title="Integrations" desc="Browse services and connect in one click. Keys are encrypted." />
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
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Connect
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
          {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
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
          <p className="flex items-center gap-1.5 text-sm font-medium">
            Custom domain <Crown className="h-3.5 w-3.5 text-yellow-400" />
          </p>
          <div className="mt-3 flex gap-2">
            <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="www.example.com" className="bg-white/5 font-mono text-xs" />
            <Button size="sm" onClick={() => void save()} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            </Button>
          </div>
          {saved && <p className="mt-2 text-xs text-zinc-500">Current: <span className="font-mono">{saved}</span></p>}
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
  const [k, setK] = useState("");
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
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
        </Button>
      </div>
      <div className="mt-4 space-y-1.5">
        {isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin text-zinc-500" />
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
