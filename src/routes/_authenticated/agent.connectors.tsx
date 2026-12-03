import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Blocks, Sparkles, BarChart3 } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { getEnabledSkills, setSkillEnabled } from "@/lib/agent-workspace.functions";
import { useAgentContext } from "@/components/agent/agent-context";
import { IconRail } from "@/components/dashboard-shell/IconRail";
import { DashboardAvatar } from "@/components/dashboard-shell/DashboardAvatar";
import {
  IntegrationsView,
  useConnectionSnapshot,
} from "@/components/dashboard-shell/IntegrationsView";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/agent/connectors")({
  head: () => ({
    meta: [
      { title: "Integrations — Black Whole" },
      { name: "description", content: "Connect the services your agent can work with." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PluginsRoute,
});

type TabId = "connectors" | "skills";

/**
 * Freebuff-style Integrations view: icon rail + centred column, search that
 * really filters, and the real connect flow per card. The capability packs
 * (Skills) tab is kept — those toggles are real and live here, inside the
 * agent provider — restyled to black/white.
 */
function PluginsRoute() {
  const [tab, setTab] = useState<TabId>("connectors");
  const { snap, refresh } = useConnectionSnapshot();

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#08090d] text-white">
      <IconRail avatar={<DashboardAvatar />} />
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[900px] px-6 pt-10 sm:px-8">
          <div className="flex gap-1 border-b border-white/10 pb-2">
            {(
              [
                { id: "connectors", label: "Integrations", icon: Blocks },
                { id: "skills", label: "Capability packs", icon: Sparkles },
              ] as { id: TabId; label: string; icon: typeof Blocks }[]
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  tab === t.id
                    ? "bg-white/10 text-white"
                    : "text-zinc-500 hover:bg-white/[0.06] hover:text-white",
                )}
              >
                <t.icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            ))}
          </div>
        </div>

        {tab === "connectors" ? (
          <IntegrationsView snapshot={snap} onRefresh={refresh} />
        ) : (
          <div className="mx-auto w-full max-w-[900px] px-6 pb-10 sm:px-8">
            <SkillsTab />
          </div>
        )}
      </main>
    </div>
  );
}

/* ---------------- Capability packs (Skills) ---------------- */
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
    <div className="pt-8">
      <h1 className="text-3xl font-bold tracking-tight text-white">Capability packs</h1>
      <p className="mb-6 mt-1 text-sm text-zinc-500">
        Pre-built capability packs. Turning one off removes its tool from the agent&apos;s chat
        toolset immediately.
      </p>
      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-6 w-6 animate-spin text-zinc-500" />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {SKILLS.map((s) => {
            const on = enabled.has(s.key);
            const Icon = s.icon;
            return (
              <div
                key={s.key}
                className={cn(
                  "flex items-start justify-between gap-3 rounded-xl border bg-[#141416] p-4 transition-colors",
                  on ? "border-white/25" : "border-white/[0.08]",
                )}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white">{s.name}</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{s.desc}</p>
                  </div>
                </div>
                <button
                  onClick={() => toggle(s)}
                  disabled={busy === s.key}
                  role="switch"
                  aria-checked={on}
                  aria-label={`Toggle ${s.name}`}
                  className={cn(
                    "relative mt-1 h-5 w-10 shrink-0 rounded-full transition-colors disabled:opacity-50",
                    on ? "bg-white" : "bg-white/20",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 h-4 w-4 rounded-full transition-all",
                      on ? "left-5 bg-black" : "left-0.5 bg-white",
                    )}
                  />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
