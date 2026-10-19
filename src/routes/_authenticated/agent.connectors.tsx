import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plug, Blocks, Sparkles, BarChart3, Loader2 } from "lucide-react";
import { getEnabledSkills, setSkillEnabled } from "@/lib/agent-workspace.functions";
import { IntegrationGrid } from "@/components/agent/IntegrationGrid";
import { useAgentContext } from "@/components/agent/agent-context";

export const Route = createFileRoute("/_authenticated/agent/connectors")({
  component: PluginsRoute,
});

type TabId = "connectors" | "skills";

function PluginsRoute() {
  const [tab, setTab] = useState<TabId>("connectors");
  return (
    <div className="replit-panel rounded-2xl border border-white/10 p-6">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Blocks className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-bold font-display text-foreground">
            Integrations & Capability Packs
          </h2>
        </div>
        <span className="text-[10px] font-mono rounded border border-white/10 bg-white/5 px-2 py-0.5 text-muted-foreground">
          MCP & Tools
        </span>
      </div>
      <div className="mb-5 flex gap-1 border-b border-white/10 pb-2">
        {(
          [
            { id: "connectors", label: "Connectors", icon: Plug },
            { id: "skills", label: "Skills", icon: Sparkles },
          ] as { id: TabId; label: string; icon: typeof Plug }[]
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-mono font-medium transition ${
              tab === t.id
                ? "bg-primary/20 text-primary border border-primary/30"
                : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
            }`}
          >
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "connectors" ? <ConnectorsTab /> : <SkillsTab />}
    </div>
  );
}

/* ---------------- Connectors ---------------- */
function ConnectorsTab() {
  return <IntegrationGrid variant="full" />;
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
      <p className="mb-5 text-xs font-mono text-muted-foreground">
        Pre-built capability packs. Turning one off removes its tool from the agent's chat
        toolset immediately.
      </p>
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {SKILLS.map((s) => {
            const on = enabled.has(s.key);
            const Icon = s.icon;
            return (
              <div
                key={s.key}
                className={`replit-card flex items-start justify-between gap-3 rounded-xl p-4 border transition ${
                  on ? "border-primary/40 bg-primary/5" : "border-white/10"
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-xs text-foreground">
                      {s.name}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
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
                  className={`relative mt-1 h-5 w-10 shrink-0 rounded-full transition disabled:opacity-50 ${
                    on ? "bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.5)]" : "bg-white/20"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                      on ? "left-5" : "left-0.5"
                    }`}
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
