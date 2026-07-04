import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Loader2, Plug, Blocks, Server, Search, Sparkles, BarChart3 } from "lucide-react";
import { listConnectors, setConnectorStatus } from "@/lib/agent-settings.functions";
import { getEnabledSkills, setSkillEnabled } from "@/lib/agent-workspace.functions";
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

/* ---------------- Connectors (unchanged behaviour) ---------------- */
type Connector = {
  key: string;
  name: string;
  type: string;
  desc: string;
  emoji: string;
  available: boolean;
};

const CONNECTORS: Connector[] = [
  { key: "google", name: "Google", type: "oauth", emoji: "🔗", desc: "Search Console, Sheets & Drive access.", available: true },
  { key: "slack", name: "Slack", type: "oauth", emoji: "💬", desc: "Send alerts & reports to your channels.", available: true },
  { key: "github", name: "GitHub", type: "oauth", emoji: "🐙", desc: "Repos, issues & deploy signals.", available: false },
  { key: "notion", name: "Notion", type: "oauth", emoji: "📝", desc: "Read & write pages and databases.", available: false },
  { key: "stripe", name: "Stripe", type: "api_key", emoji: "💳", desc: "Revenue, customers & payment events.", available: false },
  { key: "linear", name: "Linear", type: "oauth", emoji: "📐", desc: "Create & track issues from chat.", available: false },
  { key: "gmail", name: "Gmail", type: "oauth", emoji: "✉️", desc: "Draft & send emails on your behalf.", available: false },
  { key: "discord", name: "Discord", type: "oauth", emoji: "🎮", desc: "Post updates to your servers.", available: false },
];

function ConnectorsTab() {
  const { agentId } = useAgentContext();
  const listFn = useServerFn(listConnectors);
  const setFn = useServerFn(setConnectorStatus);
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const rows = (await listFn({ data: { agentId } })) as {
          connector_name: string;
          status: string | null;
        }[];
        const map: Record<string, string> = {};
        rows.forEach((r) => (map[r.connector_name] = r.status ?? "disconnected"));
        setStatuses(map);
      } catch {
        /* ignore */
      } finally {
        setLoading(false);
      }
    })();
  }, [agentId, listFn]);

  async function toggle(c: Connector) {
    if (!c.available) return;
    const connected = statuses[c.key] === "connected";
    const next = connected ? "disconnected" : "connected";
    setBusy(c.key);
    try {
      await setFn({
        data: { agentId, connectorName: c.key, connectorType: c.type, status: next },
      });
      setStatuses((prev) => ({ ...prev, [c.key]: next }));
      toast.success(next === "connected" ? `${c.name} connected` : `${c.name} disconnected`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update connector");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <p className="mb-5 text-sm" style={{ color: "#6B6B6B" }}>
        Give your agent access to the tools you already use. More providers unlock as their
        credentials are added.
      </p>
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: "#6366F1" }} />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {CONNECTORS.map((c) => {
            const connected = statuses[c.key] === "connected";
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
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs" style={{ color: "#6B6B6B" }}>
                    {c.desc}
                  </p>
                </div>
                {c.available ? (
                  <button
                    onClick={() => toggle(c)}
                    disabled={busy === c.key}
                    className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60"
                    style={
                      connected
                        ? { border: "1px solid #E5E5E0", color: "#6B6B6B", background: "#FFFFFF" }
                        : { background: "#6366F1", color: "#FFFFFF" }
                    }
                  >
                    {busy === c.key ? "…" : connected ? "Disconnect" : "Connect"}
                  </button>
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
  { key: "backend_functions", name: "Backend Functions", desc: "Create and run scheduled automations & background tasks.", icon: Server },
  { key: "web_search", name: "Web Research", desc: "Live web search grounded in real results (Tavily).", icon: Search },
  { key: "generate_app", name: "Code Generation", desc: "Generate & preview complete websites with Gemini.", icon: Sparkles },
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
