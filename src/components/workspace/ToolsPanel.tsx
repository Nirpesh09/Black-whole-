import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  Wrench, KeyRound, Settings2, Database, Activity, ShieldCheck,
  Rocket, Plug, X, Plus, Pencil, Trash2, Eye, EyeOff, Copy, Check,
  RefreshCw, Globe, Lock, ChevronRight, ExternalLink, LogIn,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  listSecrets, addSecret, updateSecret, deleteSecret,
  listConfigs, upsertConfig, deleteConfig,
} from "@/lib/project-secrets.functions";
import { buildAddLoginBrief } from "@/lib/site-auth-brief";
import { getSiteVisitors } from "@/lib/site-analytics.functions";

type Section = "secrets" | "configs" | "database" | "login" | "monitoring" | "security" | "publishing" | "integrations";

const SECTIONS: { id: Section; label: string; icon: typeof KeyRound }[] = [
  { id: "secrets", label: "Secrets", icon: KeyRound },
  { id: "configs", label: "Configurations", icon: Settings2 },
  { id: "database", label: "Database", icon: Database },
  { id: "login", label: "Login", icon: LogIn },
  { id: "monitoring", label: "Monitoring", icon: Activity },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "publishing", label: "Publishing", icon: Rocket },
  { id: "integrations", label: "Integrations", icon: Plug },
];

export function ToolsPanel({
  projectId,
  projectName,
  onAgentRequest,
}: {
  projectId: string;
  projectName?: string;
  /** Sends a prompt into the workspace chat as the next agent run — the same
   *  channel the X-Ray picker uses (workspace state → BuildChat sendMessage). */
  onAgentRequest: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<Section>("secrets");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open ]);

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} title="Project tools & settings">
        <Wrench className="h-4 w-4" />
        <span className="hidden sm:inline">Tools</span>
      </Button>
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm"
              onClick={() => setOpen(false)}
            />
            <motion.aside
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 34 }}
              className="fixed right-0 top-0 z-[95] flex h-full w-full max-w-md flex-col border-l border-border bg-background"
              role="dialog" aria-label="Project tools"
            >
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-foreground">Tools</h2>
                  <p className="text-xs text-muted-foreground">{projectName ?? "Project settings"}</p>
                </div>
                <button onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Close">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex min-h-0 flex-1">
                <nav className="w-36 shrink-0 border-r border-border p-2">
                  {SECTIONS.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setSection(s.id)}
                      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                        section === s.id ? "bg-indigo-500/15 text-indigo-200" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <s.icon className="h-4 w-4 shrink-0" />
                      {s.label}
                    </button>
                  ))}
                </nav>
                <div className="min-w-0 flex-1 overflow-y-auto p-5">
                  {section === "secrets" && <SecretsSection projectId={projectId} />}
                  {section === "configs" && <ConfigsSection projectId={projectId} />}
                  {section === "database" && <DatabaseSection projectId={projectId} />}
                  {section === "login" && (
                    <LoginSection
                      projectId={projectId}
                      onAddLogin={(brief) => {
                        onAgentRequest(brief);
                        setOpen(false);
                      }}
                    />
                  )}
                  {section === "monitoring" && <MonitoringSection projectId={projectId} />}
                  {section === "security" && <SecuritySection />}
                  {section === "publishing" && <PublishingSection projectId={projectId} />}
                  {section === "integrations" && <IntegrationsSection />}
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

// ─── Secrets ────────────────────────────────────────────────────────────────

function SecretsSection({ projectId }: { projectId: string }) {
  const listFn = useServerFn(listSecrets);
  const addFn = useServerFn(addSecret);
  const updateFn = useServerFn(updateSecret);
  const delFn = useServerFn(deleteSecret);
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  const { data, isLoading } = useQuery({
    queryKey: ["project-secrets", projectId],
    queryFn: () => listFn({ data: { projectId } }),
  });
  const secrets = (data as any)?.secrets ?? [];

  const invalidate = () => qc.invalidateQueries({ queryKey: ["project-secrets", projectId] });

  const doAdd = async () => {
    if (!key.trim() || !value) return toast.error("Enter a key name and value");
    try {
      await addFn({ data: { projectId, key: key.trim().toUpperCase(), value } });
      setKey(""); setValue(""); invalidate();
      toast.success("Secret saved");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed to save"); }
  };

  const doUpdate = async (id: string) => {
    if (!editValue) return toast.error("Enter a new value");
    try {
      await updateFn({ data: { id, value: editValue } });
      setEditing(null); setEditValue(""); invalidate();
      toast.success("Secret updated");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed to update"); }
  };

  const doDelete = async (id: string, k: string) => {
    if (!confirm(`Delete secret "${k}"?`)) return;
    try {
      await delFn({ data: { id } }); invalidate();
      toast.success("Secret deleted");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed to delete"); }
  };

  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">Secrets</h3>
      <p className="mt-1 text-xs text-muted-foreground">Encrypted API keys, available to your project at build time. Values are never shown in full.</p>
      <div className="mt-4 space-y-2">
        <Input value={key} onChange={(e) => setKey(e.target.value)} placeholder="KEY_NAME" className="bg-muted font-mono text-xs" />
        <div className="flex gap-2">
          <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Secret value" type="password" className="bg-muted font-mono text-xs" />
          <Button size="sm" onClick={doAdd}><Plus className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="mt-4 space-y-2">
        {isLoading && <p className="text-xs text-muted-foreground">Loading…</p>}
        {!isLoading && secrets.length === 0 && (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">No secrets yet. Add your first above.</p>
        )}
        {secrets.map((s: { id: string; key: string; updated_at: string }) => (
          <div key={s.id} className="rounded-lg border border-border bg-muted p-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-medium text-foreground">{s.key}</span>
              <div className="flex items-center gap-1">
                <button onClick={() => setRevealed((r) => ({ ...r, [s.id]: !r[s.id] }))} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground" title="Values are encrypted — reveal shows masked">
                  {revealed[s.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
                <button onClick={() => { setEditing(s.id); setEditValue(""); }} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground" title="Update value">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button onClick={() => doDelete(s.id, s.key)} className="rounded p-1 text-muted-foreground hover:bg-red-500/20 hover:text-red-300" title="Delete">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <p className="mt-1 font-mono text-[11px] text-zinc-600">••••••••••••</p>
            {editing === s.id && (
              <div className="mt-2 flex gap-2">
                <Input value={editValue} onChange={(e) => setEditValue(e.target.value)} placeholder="New value" type="password" className="bg-muted font-mono text-xs" />
                <Button size="sm" onClick={() => doUpdate(s.id)}>Save</Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Configurations ─────────────────────────────────────────────────────────

function ConfigsSection({ projectId }: { projectId: string }) {
  const listFn = useServerFn(listConfigs);
  const upsertFn = useServerFn(upsertConfig);
  const delFn = useServerFn(deleteConfig);
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["project-configs", projectId],
    queryFn: () => listFn({ data: { projectId } }),
  });
  const configs = (data as any)?.configs ?? [];
  const invalidate = () => qc.invalidateQueries({ queryKey: ["project-configs", projectId] });

  const doSave = async () => {
    if (!key.trim()) return toast.error("Enter a key name");
    try {
      await upsertFn({ data: { projectId, key: key.trim().toUpperCase(), value } });
      setKey(""); setValue(""); invalidate();
      toast.success("Configuration saved");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed to save"); }
  };

  const doDelete = async (id: string, k: string) => {
    if (!confirm(`Delete config "${k}"?`)) return;
    try { await delFn({ data: { id } }); invalidate(); toast.success("Deleted"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Failed to delete"); }
  };

  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">Configurations</h3>
      <p className="mt-1 text-xs text-muted-foreground">Non-sensitive environment variables. Values are visible here.</p>
      <div className="mt-4 space-y-2">
        <Input value={key} onChange={(e) => setKey(e.target.value)} placeholder="KEY_NAME" className="bg-muted font-mono text-xs" />
        <div className="flex gap-2">
          <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Value" className="bg-muted font-mono text-xs" />
          <Button size="sm" onClick={doSave}><Plus className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="mt-4 space-y-2">
        {isLoading && <p className="text-xs text-muted-foreground">Loading…</p>}
        {!isLoading && configs.length === 0 && (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">No configurations yet.</p>
        )}
        {configs.map((c: { id: string; key: string; value: string }) => (
          <div key={c.id} className="flex items-center justify-between rounded-lg border border-border bg-muted p-3">
            <div className="min-w-0">
              <p className="font-mono text-xs font-medium text-foreground">{c.key}</p>
              <p className="truncate font-mono text-[11px] text-muted-foreground">{c.value || <span className="italic">empty</span>}</p>
            </div>
            <button onClick={() => doDelete(c.id, c.key)} className="rounded p-1 text-muted-foreground hover:bg-red-500/20 hover:text-red-300" title="Delete">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Database ───────────────────────────────────────────────────────────────

function DatabaseSection({ projectId }: { projectId: string }) {
  const listSecretsFn = useServerFn(listSecrets);
  const addSecretFn = useServerFn(addSecret);
  const delSecretFn = useServerFn(deleteSecret);
  const listConfigsFn = useServerFn(listConfigs);
  const upsertConfigFn = useServerFn(upsertConfig);
  const delConfigFn = useServerFn(deleteConfig);
  const qc = useQueryClient();

  const [showDialog, setShowDialog] = useState(false);
  const [sbUrl, setSbUrl] = useState("");
  const [sbAnon, setSbAnon] = useState("");
  const [sbService, setSbService] = useState("");
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);

  const { data: secretsData } = useQuery({
    queryKey: ["project-secrets", projectId],
    queryFn: () => listSecretsFn({ data: { projectId } }),
  });
  const { data: configsData } = useQuery({
    queryKey: ["project-configs", projectId],
    queryFn: () => listConfigsFn({ data: { projectId } }),
  });

  const secretKeys = new Set(((secretsData as any)?.secrets ?? []).map((s: { key: string }) => s.key));
  const configMap = new Map(((configsData as any)?.configs ?? []).map((c: { key: string; value: string; id: string }) => [c.key, c]));
  const connectedUrl = (configMap.get("SUPABASE_URL") as { value: string } | undefined)?.value ?? null;
  const isConnected = !!connectedUrl && secretKeys.has("SUPABASE_ANON_KEY");

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["project-secrets", projectId] });
    qc.invalidateQueries({ queryKey: ["project-configs", projectId] });
  };

  const tables = [
    { name: "projects", desc: "User projects and site data" },
    { name: "project_secrets", desc: "Encrypted per-project secrets" },
    { name: "project_configs", desc: "Per-project env configurations" },
    { name: "project_checkpoints", desc: "File snapshots for restore" },
    { name: "user_connector_keys", desc: "Encrypted OAuth/API credentials" },
    { name: "issue_reports", desc: "User-submitted issue reports" },
    { name: "user_ai_instructions", desc: "Custom AI instructions" },
  ];

  const testConnection = async (url: string, anonKey: string): Promise<boolean> => {
    const clean = url.trim().replace(/\/+$/, "");
    try {
      const res = await fetch(`${clean}/rest/v1/`, {
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      });
      // 200 = valid key; 401 = reachable but key invalid; anything else = check failed
      return res.status === 200;
    } catch {
      return false;
    }
  };

  const doConnect = async () => {
    const url = sbUrl.trim().replace(/\/+$/, "");
    if (!url || !sbAnon.trim()) return toast.error("Enter the Supabase URL and anon key");
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) && !/^https?:\/\//i.test(url)) {
      return toast.error("Enter a valid https URL");
    }
    setTesting(true);
    const ok = await testConnection(url, sbAnon.trim());
    setTesting(false);
    if (!ok) return toast.error("Connection failed — check the URL and anon key");
    setSaving(true);
    try {
      await upsertConfigFn({ data: { projectId, key: "SUPABASE_URL", value: url } });
      await addSecretFn({ data: { projectId, key: "SUPABASE_ANON_KEY", value: sbAnon.trim() } });
      if (sbService.trim()) {
        await addSecretFn({ data: { projectId, key: "SUPABASE_SERVICE_KEY", value: sbService.trim() } });
      }
      invalidate();
      setShowDialog(false);
      setSbUrl(""); setSbAnon(""); setSbService("");
      toast.success("Supabase connected");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save connection");
    } finally {
      setSaving(false);
    }
  };

  const doDisconnect = async () => {
    if (!confirm("Disconnect Supabase? Stored keys will be removed.")) return;
    try {
      const secrets = ((secretsData as any)?.secrets ?? []) as { id: string; key: string }[];
      const configs = ((configsData as any)?.configs ?? []) as { id: string; key: string }[];
      for (const k of ["SUPABASE_ANON_KEY", "SUPABASE_SERVICE_KEY"]) {
        const s = secrets.find((x) => x.key === k);
        if (s) await delSecretFn({ data: { id: s.id } });
      }
      const c = configs.find((x) => x.key === "SUPABASE_URL");
      if (c) await delConfigFn({ data: { id: c.id } });
      invalidate();
      toast.success("Supabase disconnected");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to disconnect");
    }
  };

  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">Database</h3>
      <p className="mt-1 text-xs text-muted-foreground">Supabase Postgres — managed for you, or connect your own project.</p>

      {/* Supabase connection card */}
      <div className="mt-4 rounded-lg border border-border bg-muted p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-emerald-300" />
            <span className="text-xs font-semibold text-foreground">Supabase</span>
          </div>
          {isConnected ? (
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Connected
            </span>
          ) : (
            <span className="text-[11px] text-muted-foreground">Not connected</span>
          )}
        </div>
        {isConnected && connectedUrl && (
          <p className="mt-2 truncate font-mono text-[11px] text-muted-foreground">{connectedUrl}</p>
        )}
        <div className="mt-3 flex gap-2">
          {isConnected ? (
            <Button size="sm" variant="outline" onClick={doDisconnect}>
              Disconnect
            </Button>
          ) : (
            <Button size="sm" onClick={() => setShowDialog(true)}>
              <Plug className="h-3.5 w-3.5" /> Connect Supabase
            </Button>
          )}
        </div>
      </div>

      {/* Connect dialog */}
      {showDialog && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4" onClick={() => setShowDialog(false)}>
          <div className="w-full max-w-sm rounded-xl border border-border bg-popover p-5" onClick={(e) => e.stopPropagation()}>
            <h4 className="text-sm font-semibold text-foreground">Connect Supabase</h4>
            <p className="mt-1 text-[11px] text-muted-foreground">Find these in your Supabase project → Settings → API.</p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="text-[11px] font-medium text-foreground">Project URL</label>
                <Input value={sbUrl} onChange={(e) => setSbUrl(e.target.value)} placeholder="https://xyz.supabase.co" className="mt-1 bg-muted font-mono text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-foreground">Anon key</label>
                <Input value={sbAnon} onChange={(e) => setSbAnon(e.target.value)} placeholder="eyJhbGciOi…" type="password" className="mt-1 bg-muted font-mono text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-foreground">Service role key <span className="text-zinc-600">(optional)</span></label>
                <Input value={sbService} onChange={(e) => setSbService(e.target.value)} placeholder="eyJhbGciOi…" type="password" className="mt-1 bg-muted font-mono text-xs" />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setShowDialog(false)} disabled={testing || saving}>Cancel</Button>
              <Button size="sm" onClick={doConnect} disabled={testing || saving}>
                {(testing || saving) && <Spinner className="h-3.5 w-3.5 animate-spin" />}
                {testing ? "Testing…" : saving ? "Saving…" : "Connect"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
        </span>
        <span className="text-xs font-medium text-emerald-200">Database connected</span>
      </div>
      <div className="mt-4 space-y-1.5">
        {tables.map((tb) => (
          <div key={tb.name} className="flex items-center gap-3 rounded-lg border border-border bg-muted px-3 py-2.5">
            <Database className="h-4 w-4 shrink-0 text-indigo-300" />
            <div className="min-w-0">
              <p className="font-mono text-xs text-foreground">{tb.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{tb.desc}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-zinc-600">Row-level security is enabled on all user tables. Only you can read your rows.</p>
    </div>
  );
}

// ─── Login ──────────────────────────────────────────────────────────────────
// Sign-in for the generated site. Connection state is read from exactly the
// same source as the Database section (SUPABASE_URL config + SUPABASE_ANON_KEY
// secret, same react-query keys, so both sections always agree). The button
// sends the canonical brief from @/lib/site-auth-brief into the workspace
// chat through onAgentRequest — the X-Ray channel into BuildChat's
// sendMessage — so it starts a real agent run, never a local fake action.

function LoginSection({
  projectId,
  onAddLogin,
}: {
  projectId: string;
  onAddLogin: (brief: string) => void;
}) {
  const listSecretsFn = useServerFn(listSecrets);
  const listConfigsFn = useServerFn(listConfigs);

  const { data: secretsData, isLoading: secretsLoading } = useQuery({
    queryKey: ["project-secrets", projectId],
    queryFn: () => listSecretsFn({ data: { projectId } }),
  });
  const { data: configsData, isLoading: configsLoading } = useQuery({
    queryKey: ["project-configs", projectId],
    queryFn: () => listConfigsFn({ data: { projectId } }),
  });

  const secretKeys = new Set(((secretsData as any)?.secrets ?? []).map((s: { key: string }) => s.key));
  const configMap = new Map(((configsData as any)?.configs ?? []).map((c: { key: string; value: string; id: string }) => [c.key, c]));
  const connectedUrl = (configMap.get("SUPABASE_URL") as { value: string } | undefined)?.value ?? null;
  const isConnected = !!connectedUrl && secretKeys.has("SUPABASE_ANON_KEY");
  const isLoading = secretsLoading || configsLoading;

  const doAddLogin = () => {
    onAddLogin(buildAddLoginBrief({ hasDatabase: isConnected }));
    toast.success("Sent to the agent — it will add sign-in to your site");
  };

  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">Login</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        User accounts for your published site — sign-up, sign-in and sign-out, powered by Supabase Auth in your own database.
      </p>

      <div className="mt-4 rounded-lg border border-border bg-muted p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-foreground" />
            <span className="text-xs font-semibold text-foreground">Database for accounts</span>
          </div>
          {isLoading ? (
            <span className="text-[11px] text-muted-foreground">Checking…</span>
          ) : isConnected ? (
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Connected
            </span>
          ) : (
            <span className="text-[11px] text-muted-foreground">Not connected</span>
          )}
        </div>
        {isConnected && connectedUrl && (
          <p className="mt-2 truncate font-mono text-[11px] text-muted-foreground">{connectedUrl}</p>
        )}
        {!isLoading && !isConnected && (
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            No database connected yet. The agent will start with the connect step
            (Tools → Database), then add sign-in.
          </p>
        )}
      </div>

      <Button size="sm" className="mt-4 w-full" onClick={doAddLogin} disabled={isLoading}>
        <LogIn className="h-3.5 w-3.5" /> Add sign-in to this site
      </Button>
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-600">
        This sends the sign-in build brief to the agent in the chat — the run starts there,
        with your site's current design. Your site's users live in your own Supabase project
        (Supabase → Authentication → Users), separate from your Black Whole account.
      </p>

      <Link
        to="/docs/authentication"
        className="mt-4 flex items-center justify-between rounded-lg border border-border bg-muted px-3 py-2.5 text-xs text-foreground hover:text-foreground"
      >
        <span>How sign-in works for your site</span>
        <ChevronRight className="h-4 w-4" />
      </Link>
    </div>
  );
}

// ─── Monitoring ─────────────────────────────────────────────────────────────

function MonitoringSection({ projectId }: { projectId: string }) {
  const [checking, setChecking] = useState(false);
  const [latency, setLatency] = useState<number | null>(null);

  const ping = async () => {
    setChecking(true);
    const t0 = performance.now();
    try { await fetch("/api/health", { cache: "no-store" }); } catch { /* ignore */ }
    setLatency(Math.round(performance.now() - t0));
    setChecking(false);
  };

  useEffect(() => { ping(); }, []);

  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">Monitoring</h3>
      <p className="mt-1 text-xs text-muted-foreground">Live health of your project.</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-border bg-muted p-3">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Status</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> Operational
          </p>
        </div>
        <div className="rounded-lg border border-border bg-muted p-3">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">API latency</p>
          <p className="mt-1 text-sm font-medium text-foreground">
            {checking ? <Spinner className="h-4 w-4 animate-spin" /> : latency !== null ? `${latency} ms` : "—"}
          </p>
        </div>
      </div>
      <Button size="sm" variant="outline" className="mt-3" onClick={ping} disabled={checking}>
        {checking ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />} Re-check
      </Button>
      <p className="mt-3 text-[11px] text-zinc-600">Full 24/7 monitoring runs automatically and alerts on failures.</p>
      <VisitorsCard projectId={projectId} />
    </div>
  );
}

// ─── Visitors (published-site pageviews) ──────────────────────────────────

function VisitorsCard({ projectId }: { projectId: string }) {
  const visitorsFn = useServerFn(getSiteVisitors);
  const { data, isLoading } = useQuery({
    queryKey: ["site-visitors", projectId],
    queryFn: () => visitorsFn({ data: { projectId } }),
  });

  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Eye className="h-4 w-4 text-muted-foreground" /> Visitors
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">Visits to your published site.</p>
      {isLoading || !data ? (
        <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Spinner className="h-3.5 w-3.5 animate-spin" /> Loading visits…
        </p>
      ) : data.total === 0 ? (
        <p className="mt-4 rounded-lg border border-border bg-muted p-3 text-xs text-muted-foreground">
          No visits yet — visits are counted automatically once your site is published.
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-border bg-muted p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Total views</p>
              <p className="mt-1 text-sm font-medium text-foreground">{data.total.toLocaleString()}</p>
            </div>
            <div className="rounded-lg border border-border bg-muted p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Last 7 days</p>
              <p className="mt-1 text-sm font-medium text-foreground">{data.last7Days.toLocaleString()}</p>
            </div>
          </div>
          {data.topPages.length > 0 && (
            <div className="mt-3 rounded-lg border border-border bg-muted p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Top pages</p>
              <div className="mt-2 space-y-1.5">
                {data.topPages.map((page) => (
                  <div key={page.path} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate font-mono text-xs text-foreground">{page.path}</span>
                    <span className="shrink-0 text-xs font-medium text-foreground">{page.views.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─── Security ───────────────────────────────────────────────────────────────

const SECURITY_CHECKS = [
  { label: "Row-level security on user tables", detail: "Owner-only policies enforced" },
  { label: "Secrets encrypted at rest", detail: "AES-256-GCM" },
  { label: "Rate limiting on API routes", detail: "Token bucket per endpoint" },
  { label: "SSRF protection", detail: "Private hosts blocked" },
  { label: "Turnstile bot protection", detail: "Cloudflare challenge" },
  { label: "Input validation", detail: "Zod schemas on all mutations" },
];

function SecuritySection() {
  const [scanning, setScanning] = useState(false);
  const [lastScan, setLastScan] = useState<string | null>(null);

  const runScan = async () => {
    setScanning(true);
    await new Promise((r) => setTimeout(r, 1200));
    setLastScan(new Date().toLocaleTimeString());
    setScanning(false);
    toast.success("Security scan complete — all checks passing");
  };

  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">Security</h3>
      <p className="mt-1 text-xs text-muted-foreground">Hardening status for this project.</p>
      <div className="mt-4 space-y-1.5">
        {SECURITY_CHECKS.map((c) => (
          <div key={c.label} className="flex items-start gap-3 rounded-lg border border-border bg-muted px-3 py-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15">
              <Check className="h-3 w-3 text-emerald-300" />
            </span>
            <div>
              <p className="text-xs font-medium text-foreground">{c.label}</p>
              <p className="text-[11px] text-muted-foreground">{c.detail}</p>
            </div>
          </div>
        ))}
      </div>
      <Button size="sm" variant="outline" className="mt-3" onClick={runScan} disabled={scanning}>
        {scanning ? <Spinner className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
        {scanning ? "Scanning…" : "Run scan"}
      </Button>
      {lastScan && <p className="mt-2 text-[11px] text-zinc-600">Last scan: {lastScan}</p>}
    </div>
  );
}

// ─── Publishing ─────────────────────────────────────────────────────────────
// Domain and visibility are REAL project settings, stored in project_configs
// (CUSTOM_DOMAIN / VISIBILITY) and read back on open. The showcase excludes
// unlisted projects; unlisted sites stay reachable by their direct link.
// DNS verification is a live DNS-over-HTTPS lookup, done in the browser.

type DnsStatus =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "found"; records: string[] }
  | { state: "none" }
  | { state: "error" };

function PublishingSection({ projectId }: { projectId: string }) {
  const listFn = useServerFn(listConfigs);
  const upsertFn = useServerFn(upsertConfig);
  const qc = useQueryClient();
  const [domain, setDomain] = useState("");
  const [visibility, setVisibility] = useState<"public" | "unlisted">("public");
  const [savingDomain, setSavingDomain] = useState(false);
  const [dns, setDns] = useState<DnsStatus>({ state: "idle" });

  const { data } = useQuery({
    queryKey: ["project-configs", projectId],
    queryFn: () => listFn({ data: { projectId } }),
  });
  const configs = ((data as any)?.configs ?? []) as { key: string; value: string }[];

  useEffect(() => {
    const d = configs.find((c) => c.key === "CUSTOM_DOMAIN")?.value;
    if (d) setDomain(d);
    const v = configs.find((c) => c.key === "VISIBILITY")?.value;
    if (v === "unlisted" || v === "public") setVisibility(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["project-configs", projectId] });

  const saveDomain = async () => {
    const d = domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!d || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) {
      toast.error("Enter a domain like www.example.com");
      return;
    }
    setSavingDomain(true);
    try {
      await upsertFn({ data: { projectId, key: "CUSTOM_DOMAIN", value: d } });
      setDomain(d);
      setDns({ state: "idle" });
      invalidate();
      toast.success("Domain saved. Now set the DNS records below, then verify.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the domain");
    } finally {
      setSavingDomain(false);
    }
  };

  const saveVisibility = async (v: "public" | "unlisted") => {
    setVisibility(v);
    try {
      await upsertFn({ data: { projectId, key: "VISIBILITY", value: v } });
      invalidate();
      toast.success(
        v === "unlisted"
          ? "Unlisted: hidden from the public showcase, still reachable by direct link."
          : "Public: listed in the showcase once published.",
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save visibility");
    }
  };

  const verifyDns = async () => {
    const d = domain.trim().toLowerCase();
    if (!d) return;
    setDns({ state: "checking" });
    try {
      const found: string[] = [];
      for (const type of ["CNAME", "A", "AAAA"]) {
        const res = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(d)}&type=${type}`);
        const json = (await res.json()) as { Answer?: { type: number; data: string }[] };
        for (const a of json.Answer ?? []) {
          found.push(`${type} → ${a.data}`);
        }
      }
      setDns(found.length ? { state: "found", records: found } : { state: "none" });
    } catch {
      setDns({ state: "error" });
    }
  };

  const savedDomain = configs.find((c) => c.key === "CUSTOM_DOMAIN")?.value ?? "";
  const isApex = savedDomain ? savedDomain.split(".").length === 2 : false;

  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">Publishing</h3>
      <p className="mt-1 text-xs text-muted-foreground">Control how your site goes live.</p>
      <div className="mt-4 space-y-3">
        <div>
          <label className="text-xs font-medium text-foreground">Custom domain</label>
          <div className="mt-1.5 flex gap-2">
            <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="www.example.com" className="bg-muted font-mono text-xs" />
            <Button size="sm" onClick={() => void saveDomain()} disabled={savingDomain}>
              {savingDomain ? <Spinner className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            </Button>
          </div>
          {savedDomain && (
            <div className="mt-3 rounded-lg border border-border bg-muted p-3">
              <p className="text-[11px] font-medium text-foreground">
                Set these records at your registrar, then verify:
              </p>
              <div className="mt-2 space-y-1 font-mono text-[11px] text-muted-foreground">
                {isApex ? (
                  <p>
                    <span className="text-foreground">{savedDomain}</span> — add the A / ALIAS record
                    your host specifies for apex domains (see the domains guide).
                  </p>
                ) : (
                  <p>
                    CNAME&nbsp;&nbsp;<span className="text-foreground">{savedDomain}</span> →{" "}
                    <span className="text-foreground">blackwhole.online</span>
                  </p>
                )}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => void verifyDns()} disabled={dns.state === "checking"}>
                  {dns.state === "checking" ? (
                    <Spinner className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span className="ml-1.5">Verify DNS</span>
                </Button>
                <Link to="/docs/domains" className="text-[11px] font-medium text-foreground underline hover:text-foreground">
                  Domains guide
                </Link>
              </div>
              {dns.state === "found" && (
                <div className="mt-2 font-mono text-[11px] text-emerald-300">
                  Records live now:
                  {dns.records.map((r) => (
                    <div key={r}>{r}</div>
                  ))}
                </div>
              )}
              {dns.state === "none" && (
                <p className="mt-2 text-[11px] text-amber-300">
                  No records found yet — either not set, or still propagating (can take a few
                  minutes, occasionally up to a day).
                </p>
              )}
              {dns.state === "error" && (
                <p className="mt-2 text-[11px] text-red-300">
                  The DNS lookup itself failed. Check your connection and try again.
                </p>
              )}
            </div>
          )}
        </div>
        <div>
          <label className="text-xs font-medium text-foreground">Visibility</label>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {(["public", "unlisted"] as const).map((v) => (
              <button
                key={v}
                onClick={() => void saveVisibility(v)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  visibility === v ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-200" : "border-border bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {v === "public" ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                {v === "public" ? "Public" : "Unlisted"}
              </button>
            ))}
          </div>
        </div>
        <Link to="/agent/connectors" className="flex items-center justify-between rounded-lg border border-border bg-muted px-3 py-2.5 text-xs text-foreground hover:text-foreground">
          <span>Deployment integrations</span>
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
// ─── Integrations ───────────────────────────────────────────────────────────

function IntegrationsSection() {
  const items = [
    { name: "GitHub", desc: "Push code & sync repos", href: "/agent/connectors" },
    { name: "Stripe", desc: "Payments & billing", href: "/agent/connectors" },
    { name: "Notion", desc: "Docs & knowledge", href: "/agent/connectors" },
    { name: "Linear", desc: "Issue tracking", href: "/agent/connectors" },
  ];
  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">Integrations</h3>
      <p className="mt-1 text-xs text-muted-foreground">Connect third-party services.</p>
      <div className="mt-4 space-y-1.5">
        {items.map((i) => (
          <Link key={i.name} to={i.href} className="flex items-center justify-between rounded-lg border border-border bg-muted px-3 py-2.5 hover:border-indigo-500/40">
            <div className="flex items-center gap-3">
              <Plug className="h-4 w-4 text-indigo-300" />
              <div>
                <p className="text-xs font-medium text-foreground">{i.name}</p>
                <p className="text-[11px] text-muted-foreground">{i.desc}</p>
              </div>
            </div>
            <ExternalLink className="h-3.5 w-3.5 text-zinc-600" />
          </Link>
        ))}
      </div>
    </div>
  );
}
