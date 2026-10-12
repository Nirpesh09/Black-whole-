import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Loader2, Plug, Blocks, Sparkles, BarChart3, RefreshCw, CircleAlert, X, KeyRound, ExternalLink } from "lucide-react";
import { checkIntegrationHealth } from "@/lib/agent-settings.functions";
import { beginGithubOAuth, disconnectGithub, githubStatus } from "@/lib/github.functions";
import { getEnabledSkills, setSkillEnabled } from "@/lib/agent-workspace.functions";
import { connectConnector, disconnectConnector, getConnectorStatus } from "@/lib/connector-keys.functions";
import { useAgentContext } from "@/components/agent/agent-context";

export const Route = createFileRoute("/_authenticated/agent/connectors")({
  component: PluginsRoute,
});

type TabId = "connectors" | "skills";

function PluginsRoute() {
  const [tab, setTab] = useState<TabId>("connectors");
  return (
    <div className="rounded-2xl border p-6" style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}>
      <div className="mb-4 flex items-center gap-2">
        <Blocks className="h-5 w-5" style={{ color: "#6366F1" }} />
        <h2 className="text-lg font-bold" style={{ color: "#1A1A1A" }}>
          Plugins
        </h2>
      </div>
      <div className="mb-5 flex gap-1 border-b pb-2" style={{ borderColor: "#E5E5E0" }}>
        {(
          [
            { id: "connectors", label: "Connectors", icon: Plug },
            { id: "skills", label: "Skills", icon: Sparkles },
          ] as { id: TabId; label: string; icon: typeof Plug }[]
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition"
            style={
              tab === t.id
                ? { background: "rgba(99,102,241,0.12)", color: "#6366F1" }
                : { color: "#6B6B6B" }
            }
          >
            <t.icon className="h-4 w-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "connectors" ? <ConnectorsTab /> : <SkillsTab />}
    </div>
  );
}

/* ---------------- Connectors ---------------- */
type ConnectorKey = "google" | "slack" | "github" | "notion" | "stripe" | "linear" | "gmail" | "discord";

type Connector = {
  key: ConnectorKey;
  name: string;
  desc: string;
  emoji: string;
  kind: "oauth" | "api_key" | "oauth_live" | "soon";
  keyUrl?: string;
  keyHint?: string;
};

const CONNECTORS: Connector[] = [
  { key: "github", name: "GitHub", emoji: "🐙", desc: "Repos, issues & deploy signals.", kind: "oauth_live", keyUrl: "https://github.com/settings/tokens/new", keyHint: "Prefer one-click connect. Or create a Personal Access Token with repo scope" },
  { key: "stripe", name: "Stripe", emoji: "💳", desc: "Revenue, customers & payment events.", kind: "api_key", keyUrl: "https://dashboard.stripe.com/apikeys", keyHint: "Use your Secret key (starts with sk_)" },
  { key: "notion", name: "Notion", emoji: "📝", desc: "Read & write pages and databases.", kind: "api_key", keyUrl: "https://www.notion.so/my-account/integrations", keyHint: "Create an integration and copy the Internal Integration Secret" },
  { key: "linear", name: "Linear", emoji: "📐", desc: "Create & track issues from chat.", kind: "api_key", keyUrl: "https://linear.app/settings/api", keyHint: "Create a Personal API key" },
  { key: "google", name: "Google", emoji: "🔗", desc: "Search Console, Sheets & Drive access.", kind: "soon" },
  { key: "slack", name: "Slack", emoji: "💬", desc: "Send alerts & reports to your channels.", kind: "soon" },
  { key: "gmail", name: "Gmail", emoji: "✉️", desc: "Draft & send emails on your behalf.", kind: "soon" },
  { key: "discord", name: "Discord", emoji: "🎮", desc: "Post updates to your servers.", kind: "soon" },
];

function ConnectorsTab() {
  const healthFn = useServerFn(checkIntegrationHealth);
  const statusFn = useServerFn(getConnectorStatus);
  const connectFn = useServerFn(connectConnector);
  const disconnectFn = useServerFn(disconnectConnector);
  const ghStatusFn = useServerFn(githubStatus);
  const beginOauth = useServerFn(beginGithubOAuth);
  const ghDisconnectFn = useServerFn(disconnectGithub);

  const [keyStatus, setKeyStatus] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [healthLoading, setHealthLoading] = useState(true);
  const [health, setHealth] = useState<{ key: string; name: string; status: string; detail: string }[]>([]);
  const [dialog, setDialog] = useState<Connector | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [ghStatus, setGhStatus] = useState<{ connected: boolean; username: string | null }>({
    connected: false,
    username: null,
  });
  const [oauthBusy, setOauthBusy] = useState(false);

  async function refreshHealth() {
    setHealthLoading(true);
    try {
      const result = await healthFn();
      setHealth(result.services);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not check service status");
    } finally {
      setHealthLoading(false);
    }
  }

  async function refreshKeyStatus() {
    // Independent fetches: a failure in one (e.g. BYOK table not created yet)
    // must never hide the real state of the other.
    await Promise.allSettled([
      statusFn().then((s) => {
        setKeyStatus({
          github: s.github,
          stripe: s.stripe,
          notion: s.notion,
          linear: s.linear,
        });
      }),
      ghStatusFn().then((g) => {
        setGhStatus({ connected: !!g.connected, username: g.username ?? null });
      }),
    ]);
  }

  useEffect(() => {
    (async () => {
      await refreshKeyStatus();
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void refreshHealth();
  }, [healthFn]);

  async function handleApiKeyConnect() {
    if (!dialog || !apiKey.trim()) return;
    const target = dialog;
    const key = apiKey.trim();
    const prevConnected = !!keyStatus[target.key];
    // Optimistic: show connected immediately, roll back on failure.
    setConnecting(true);
    setKeyStatus((prev) => ({ ...prev, [target.key]: true }));
    setDialog(null);
    setApiKey("");
    try {
      const result = await connectFn({ data: { connector: target.key, key } });
      toast.success(
        `${target.name} connected${result.username ? ` as ${result.username}` : ""}`,
      );
    } catch (e) {
      setKeyStatus((prev) => ({ ...prev, [target.key]: prevConnected }));
      setDialog(target);
      setApiKey(key);
      toast.error(e instanceof Error ? e.message : "Could not connect");
    } finally {
      setConnecting(false);
    }
  }

  async function handleApiKeyDisconnect(c: Connector) {
    const prev = !!keyStatus[c.key];
    // Optimistic: show disconnected immediately, roll back on failure.
    setKeyStatus((p) => ({ ...p, [c.key]: false }));
    setBusy(c.key);
    try {
      await disconnectFn({ data: { connector: c.key } });
      toast.success(`${c.name} disconnected`);
    } catch (e) {
      setKeyStatus((p) => ({ ...p, [c.key]: prev }));
      toast.error(e instanceof Error ? e.message : "Could not disconnect");
    } finally {
      setBusy(null);
    }
  }

  async function handleGithubOAuthConnect() {
    setOauthBusy(true);
    try {
      const res = await beginOauth();
      if (res?.url) {
        window.location.href = res.url;
        return; // full-page redirect to github.com
      }
      toast.error("GitHub connect is not configured yet — try a token instead.");
      setOauthBusy(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start GitHub connect");
      setOauthBusy(false);
    }
  }

  async function handleGithubDisconnect() {
    const prev = { ...ghStatus };
    setGhStatus({ connected: false, username: null });
    setBusy("github");
    try {
      await ghDisconnectFn();
      await disconnectFn({ data: { connector: "github" } }).catch(() => {});
      toast.success("GitHub disconnected");
      await refreshKeyStatus();
    } catch (e) {
      setGhStatus(prev);
      toast.error(e instanceof Error ? e.message : "Could not disconnect");
    } finally {
      setBusy(null);
    }
  }

  const isConnected = (c: Connector) =>
    c.key === "github"
      ? ghStatus.connected || !!keyStatus.github
      : c.kind === "api_key"
        ? !!keyStatus[c.key]
        : false;

  return (
    <>
      <div className="mb-6 border-b pb-6" style={{ borderColor: "#E5E5E0" }}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: "#1A1A1A" }}>Connection wizard</h3>
            <p className="mt-0.5 text-xs" style={{ color: "#6B6B6B" }}>Automatic checks for the services powering your agent.</p>
          </div>
          <button type="button" onClick={() => void refreshHealth()} disabled={healthLoading} className="grid h-9 w-9 place-items-center rounded-lg border disabled:opacity-60" style={{ borderColor: "#E5E5E0" }} aria-label="Check connections">
            <RefreshCw className={`h-4 w-4 ${healthLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {healthLoading && health.length === 0 ? (
            <div className="col-span-full flex items-center gap-2 py-4 text-sm" style={{ color: "#6B6B6B" }}><Loader2 className="h-4 w-4 animate-spin" /> Checking services…</div>
          ) : health.map((service) => {
            const connected = service.status === "connected";
            return (
              <div key={service.key} className="flex items-start gap-3 rounded-lg border p-3" style={{ borderColor: connected ? "#BBF7D0" : "#FED7AA", background: connected ? "#F0FDF4" : "#FFF7ED" }}>
                {connected ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-700" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-orange-700" />}
                <div className="min-w-0"><p className="text-sm font-semibold" style={{ color: "#1A1A1A" }}>{service.name}</p><p className="mt-0.5 text-xs" style={{ color: "#6B6B6B" }}>{service.detail}</p></div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="mb-5 text-sm" style={{ color: "#6B6B6B" }}>
        Give your agent access to the tools you already use. GitHub connects in one click;
        other services need an API key, tested instantly.
      </p>
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: "#6366F1" }} />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {CONNECTORS.map((c) => {
            const connected = isConnected(c);
            return (
              <div
                key={c.key}
                className="flex items-start justify-between gap-3 rounded-xl border p-4"
                style={{ borderColor: connected ? "#6366F1" : "#E5E5E0", background: "#FAFAF8" }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{c.emoji}</span>
                    <span className="font-semibold" style={{ color: "#1A1A1A" }}>
                      {c.name}
                    </span>
                    {connected && (
                      <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold" style={{ background: "rgba(22,163,74,0.12)", color: "#16A34A" }}>
                        <Check className="h-3 w-3" /> Connected
                        {c.key === "github" && ghStatus.username ? ` as @${ghStatus.username}` : ""}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs" style={{ color: "#6B6B6B" }}>
                    {c.desc}
                  </p>
                </div>
                {c.kind === "oauth_live" ? (
                  connected ? (
                    <button
                      onClick={() => void handleGithubDisconnect()}
                      disabled={busy === "github"}
                      className="shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60"
                      style={{ borderColor: "#E5E5E0", color: "#6B6B6B", background: "#FFFFFF" }}
                    >
                      {busy === "github" ? "…" : "Disconnect"}
                    </button>
                  ) : (
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <button
                        onClick={() => void handleGithubOAuthConnect()}
                        disabled={oauthBusy}
                        className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition disabled:opacity-60"
                        style={{ background: "#6366F1" }}
                      >
                        {oauthBusy ? "…" : "Connect"}
                      </button>
                      <button
                        onClick={() => { setDialog(c); setApiKey(""); }}
                        className="text-[10.5px] underline"
                        style={{ color: "#9A9A94" }}
                      >
                        use a token instead
                      </button>
                    </div>
                  )
                ) : c.kind === "api_key" ? (
                  connected ? (
                    <button
                      onClick={() => handleApiKeyDisconnect(c)}
                      disabled={busy === c.key}
                      className="shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60"
                      style={{ borderColor: "#E5E5E0", color: "#6B6B6B", background: "#FFFFFF" }}
                    >
                      {busy === c.key ? "…" : "Disconnect"}
                    </button>
                  ) : (
                    <button
                      onClick={() => { setDialog(c); setApiKey(""); }}
                      className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition"
                      style={{ background: "#6366F1" }}
                    >
                      Connect
                    </button>
                  )
                ) : (
                  <span className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium" style={{ background: "#F3F3F1", color: "#9A9A94" }}>
                    Coming soon
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* API key dialog */}
      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setDialog(null)}>
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{dialog.emoji}</span>
                <h3 className="text-lg font-bold" style={{ color: "#1A1A1A" }}>
                  Connect {dialog.name}
                </h3>
              </div>
              <button onClick={() => setDialog(null)} className="rounded-lg p-1 hover:bg-gray-100" aria-label="Close">
                <X className="h-5 w-5" style={{ color: "#6B6B6B" }} />
              </button>
            </div>
            <p className="mb-3 text-sm" style={{ color: "#6B6B6B" }}>
              {dialog.keyHint}
            </p>
            {dialog.keyUrl && (
              <a
                href={dialog.keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-4 inline-flex items-center gap-1 text-sm font-medium"
                style={{ color: "#6366F1" }}
              >
                Get your API key <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <div className="relative">
              <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: "#9A9A94" }} />
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") void handleApiKeyConnect(); }}
                placeholder={`Paste your ${dialog.name} API key`}
                className="w-full rounded-lg border py-2.5 pl-10 pr-3 text-sm outline-none focus:ring-2"
                style={{ borderColor: "#E5E5E0", ["--tw-ring-color" as string]: "rgba(99,102,241,0.3)" }}
                autoFocus
              />
            </div>
            <p className="mt-2 text-xs" style={{ color: "#9A9A94" }}>
              Your key is tested instantly and stored securely. Only you can access it.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                onClick={() => setDialog(null)}
                className="flex-1 rounded-lg border px-4 py-2.5 text-sm font-semibold"
                style={{ borderColor: "#E5E5E0", color: "#6B6B6B" }}
              >
                Cancel
              </button>
              <button
                onClick={() => void handleApiKeyConnect()}
                disabled={!apiKey.trim() || connecting}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                style={{ background: "#6366F1" }}
              >
                {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {connecting ? "Testing…" : "Connect"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------------- Skills ---------------- */
type Skill = {
  key: "web_search" | "generate_app" | "backend_functions" | "data_analysis";
  name: string;
  desc: string;
  icon: typeof Sparkles;
};

const SKILLS: Skill[] = [
  { key: "backend_functions", name: "Backend Functions", desc: "Create and run scheduled automations & background tasks.", icon: Sparkles },
  { key: "web_search", name: "Web Research", desc: "Live web search grounded in real results (Tavily).", icon: Sparkles },
  { key: "generate_app", name: "Code Generation", desc: "Generate & preview complete websites instantly.", icon: Sparkles },
  { key: "data_analysis", name: "Data Analysis", desc: "Inspect and answer questions about your project data.", icon: BarChart3 },
];

function SkillsTab() {
  const { agentId } = useAgentContext();
  const getFn = useServerFn(getEnabledSkills);
  const setFn = useServerFn(setSkillEnabled);
  const [enabled, setEnabled] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = (await getFn({ data: { agentId } })) as { enabled: string[] };
        setEnabled(new Set(res.enabled));
      } catch {
        /* ignore */
      } finally {
        setLoading(false);
      }
    })();
  }, [agentId, getFn]);

  async function toggle(s: Skill) {
    const next = !enabled.has(s.key);
    setBusy(s.key);
    try {
      const res = (await setFn({ data: { agentId, skill: s.key, enabled: next } })) as {
        enabled: string[];
      };
      setEnabled(new Set(res.enabled));
      toast.success(next ? `${s.name} enabled` : `${s.name} disabled`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update skill");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <p className="mb-5 text-sm" style={{ color: "#6B6B6B" }}>
        Pre-built capability packs. Turning one off removes its tool from the agent's chat
        toolset immediately.
      </p>
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: "#6366F1" }} />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {SKILLS.map((s) => {
            const on = enabled.has(s.key);
            const Icon = s.icon;
            return (
              <div
                key={s.key}
                className="flex items-start justify-between gap-3 rounded-xl border p-4"
                style={{ borderColor: on ? "#6366F1" : "#E5E5E0", background: "#FAFAF8" }}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg" style={{ background: "rgba(99,102,241,0.12)" }}>
                    <Icon className="h-5 w-5" style={{ color: "#6366F1" }} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold" style={{ color: "#1A1A1A" }}>
                      {s.name}
                    </div>
                    <p className="mt-0.5 text-xs" style={{ color: "#6B6B6B" }}>
                      {s.desc}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => toggle(s)}
                  disabled={busy === s.key}
                  role="switch"
                  aria-checked={on}
                  aria-label={`Toggle ${s.name}`}
                  className="relative mt-1 h-6 w-11 shrink-0 rounded-full transition disabled:opacity-60"
                  style={{ background: on ? "#6366F1" : "#D4D4CE" }}
                >
                  <span
                    className="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all"
                    style={{ left: on ? "22px" : "2px" }}
                  />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
