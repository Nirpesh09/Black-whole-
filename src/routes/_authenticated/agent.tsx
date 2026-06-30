import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ArrowLeft,
  Bot,
  Plus,
  Sparkles,
  Activity,
  Bell,
  FileText,
  Globe,
  Mail,
  Zap,
  Trash2,
  Play,
  Loader2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { WarpLogo, WarpWordmark } from "@/components/WarpLogo";
import { ProGate } from "@/components/ProGate";
import { AgentActivity } from "@/components/cosmic/agent-activity";
import { runAutomationAI } from "@/lib/warp-agent.functions";

export const Route = createFileRoute("/_authenticated/agent")({
  head: () => ({
    meta: [
      { title: "Warp Agent — Your 24/7 AI Automation" },
      {
        name: "description",
        content:
          "Warp Agent is a 24/7 autonomous AI that monitors your sites, sends reports, captures leads, and connects your tools — all in plain English.",
      },
    ],
  }),
  component: AgentRoute,
});

interface Agent {
  id: string;
  name: string;
  description: string | null;
  instructions: string | null;
  status: string;
}

interface Automation {
  id: string;
  name: string;
  type: string;
  status: string;
  last_run: string | null;
}

const AUTOMATION_TYPES = [
  { type: "monitor", label: "Uptime Monitor", icon: Activity, desc: "Watch a site and alert on downtime." },
  { type: "report", label: "Weekly Report", icon: FileText, desc: "Email a performance summary on a schedule." },
  { type: "leads", label: "Lead Capture", icon: Mail, desc: "Collect and forward new form submissions." },
  { type: "alert", label: "Smart Alert", icon: Bell, desc: "Notify you when a metric crosses a threshold." },
  { type: "seo", label: "SEO Watchdog", icon: Globe, desc: "Track rankings and flag SEO regressions." },
  { type: "custom", label: "Custom Task", icon: Zap, desc: "Describe any task in plain English." },
];

function AgentRoute() {
  return (
    <ProGate>
      <WarpAgentPage />
    </ProGate>
  );
}

function WarpAgentPage() {
  const runAI = useServerFn(runAutomationAI);
  const [agent, setAgent] = useState<Agent | null>(null);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("My Warp Agent");
  const [instructions, setInstructions] = useState("");
  const [runningId, setRunningId] = useState<string | null>(null);
  const [activityKey, setActivityKey] = useState(0);


  const load = useCallback(async () => {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }
    const { data: agents } = await (supabase as any)
      .from("agents")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1);
    const a = agents?.[0] ?? null;
    setAgent(a);
    if (a) {
      const { data: autos } = await (supabase as any)
        .from("agent_automations")
        .select("*")
        .eq("agent_id", a.id)
        .order("created_at", { ascending: false });
      setAutomations(autos ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createAgent() {
    setCreating(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not signed in");
      const { data, error } = await (supabase as any)
        .from("agents")
        .insert({
          user_id: user.id,
          name: name.trim() || "My Warp Agent",
          description: "Autonomous Warp Agent",
          instructions,
          status: "active",
        })
        .select()
        .single();
      if (error) throw error;
      setAgent(data);
      toast.success("Warp Agent created — it's now on duty 24/7.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create agent");
    } finally {
      setCreating(false);
    }
  }

  async function addAutomation(type: string, label: string) {
    if (!agent) return;
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not signed in");
      const { data, error } = await (supabase as any)
        .from("agent_automations")
        .insert({
          agent_id: agent.id,
          user_id: user.id,
          name: label,
          type,
          status: "active",
        })
        .select()
        .single();
      if (error) throw error;
      setAutomations((prev) => [data, ...prev]);
      toast.success(`${label} automation added.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add automation");
    }
  }

  async function removeAutomation(id: string) {
    setAutomations((prev) => prev.filter((a) => a.id !== id));
    await (supabase as any).from("agent_automations").delete().eq("id", id);
  }

  async function runAutomation(id: string) {
    setRunningId(id);
    try {
      const res = await runAI({ data: { automationId: id } });
      setAutomations((prev) =>
        prev.map((a) => (a.id === id ? { ...a, last_run: res.lastRun } : a)),
      );
      setActivityKey((k) => k + 1);
      if (res.status === "completed") {
        toast.success(res.summary);
      } else {
        toast.error(res.summary);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Run failed");
    } finally {
      setRunningId(null);
    }
  }


  return (
    <main
      id="main-content"
      className="min-h-screen px-6 py-8"
      style={{ background: "#0f0f1a", color: "#e2e8f0" }}
    >
      <header className="mx-auto mb-8 flex max-w-5xl items-center justify-between">
        <Link to="/">
          <WarpWordmark />
        </Link>
        <Link
          to="/"
          className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm opacity-70 transition hover:opacity-100"
        >
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
      </header>

      {/* Hero */}
      <section className="mx-auto mb-10 flex max-w-3xl flex-col items-center text-center">
        <WarpLogo size={72} />
        <h1 className="mt-5 text-3xl font-bold tracking-tight md:text-4xl">Warp Agent</h1>
        <p className="mt-3 max-w-xl opacity-70">
          A 24/7 autonomous AI agent that works on your behalf — monitoring sites, sending
          reports, capturing leads, and connecting your tools. Just describe what you need.
        </p>
      </section>

      {loading ? (
        <div className="flex justify-center py-20">
          <div
            className="h-10 w-10 rounded-full border-[3px] border-[#6366f1]/30 border-t-[#6366f1]"
            style={{ animation: "spin 0.8s linear infinite" }}
          />
          <style>{"@keyframes spin{to{transform:rotate(360deg)}}"}</style>
        </div>
      ) : !agent ? (
        <section className="mx-auto max-w-xl rounded-2xl border p-7" style={{ background: "#1e1e3a", borderColor: "rgba(129,140,248,0.18)" }}>
          <div className="mb-5 flex items-center gap-2 text-lg font-semibold">
            <Bot className="h-5 w-5 text-[#818cf8]" /> Set up your agent
          </div>
          <label className="mb-1.5 block text-sm opacity-70">Agent name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mb-4 w-full rounded-xl border bg-[#0f0f1a] px-4 py-2.5 text-sm outline-none focus:border-[#6366f1]"
            style={{ borderColor: "rgba(129,140,248,0.2)" }}
          />
          <label className="mb-1.5 block text-sm opacity-70">
            What should it do? (plain English)
          </label>
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={4}
            placeholder="e.g. Watch my landing page, email me a weekly traffic report, and alert me if it goes down."
            className="mb-5 w-full resize-none rounded-xl border bg-[#0f0f1a] px-4 py-2.5 text-sm outline-none focus:border-[#6366f1]"
            style={{ borderColor: "rgba(129,140,248,0.2)" }}
          />
          <button
            onClick={createAgent}
            disabled={creating}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#6366f1] py-3 font-semibold text-white transition hover:bg-[#5457e5] disabled:opacity-70"
          >
            <Sparkles className="h-4 w-4" />
            {creating ? "Creating…" : "Create Warp Agent"}
          </button>
        </section>
      ) : (
        <div className="mx-auto max-w-5xl space-y-8">
          {/* Agent status card */}
          <section
            className="flex items-center justify-between rounded-2xl border p-6"
            style={{ background: "#1e1e3a", borderColor: "rgba(129,140,248,0.18)" }}
          >
            <div className="flex items-center gap-4">
              <WarpLogo size={48} />
              <div>
                <div className="text-lg font-semibold">{agent.name}</div>
                <div className="text-sm opacity-60">{agent.description}</div>
              </div>
            </div>
            <span className="flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-sm text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Active
            </span>
          </section>

          {/* Add automations */}
          <section>
            <h2 className="mb-4 text-lg font-semibold">Add an automation</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {AUTOMATION_TYPES.map((t) => (
                <button
                  key={t.type}
                  onClick={() => addAutomation(t.type, t.label)}
                  className="group flex flex-col items-start gap-2 rounded-2xl border p-5 text-left transition hover:border-[#6366f1]"
                  style={{ background: "#1e1e3a", borderColor: "rgba(129,140,248,0.18)" }}
                >
                  <t.icon className="h-5 w-5 text-[#818cf8]" />
                  <div className="font-semibold">{t.label}</div>
                  <div className="text-xs opacity-60">{t.desc}</div>
                  <span className="mt-1 inline-flex items-center gap-1 text-xs text-[#818cf8] opacity-0 transition group-hover:opacity-100">
                    <Plus className="h-3 w-3" /> Add
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Active automations */}
          <section>
            <h2 className="mb-4 text-lg font-semibold">
              Active automations{" "}
              <span className="text-sm font-normal opacity-50">({automations.length})</span>
            </h2>
            {automations.length === 0 ? (
              <p className="rounded-2xl border border-dashed py-10 text-center text-sm opacity-50" style={{ borderColor: "rgba(129,140,248,0.2)" }}>
                No automations yet. Add one above to put your agent to work.
              </p>
            ) : (
              <ul className="space-y-3">
                <AnimatePresence>
                  {automations.map((a) => (
                    <motion.li
                      key={a.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="flex items-center justify-between rounded-xl border p-4"
                      style={{ background: "#1e1e3a", borderColor: "rgba(129,140,248,0.18)" }}
                    >
                      <div>
                        <div className="font-medium">{a.name}</div>
                        <div className="text-xs opacity-50">
                          {a.last_run
                            ? `Last run ${new Date(a.last_run).toLocaleString()}`
                            : "Never run"}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => runAutomation(a.id)}
                          disabled={runningId === a.id}
                          className="flex items-center gap-1.5 rounded-lg bg-[#6366f1] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#5457e5] disabled:opacity-60"
                        >
                          {runningId === a.id ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" /> Running…
                            </>
                          ) : (
                            <>
                              <Play className="h-3 w-3" /> Run
                            </>
                          )}
                        </button>
                        <button
                          onClick={() => removeAutomation(a.id)}
                          className="rounded-lg p-2 opacity-60 transition hover:bg-white/5 hover:text-red-400 hover:opacity-100"
                          aria-label="Remove automation"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </section>

          {/* Live metrics, activity feed & memory */}
          <AgentActivity agentId={agent.id} refreshKey={activityKey} />
        </div>
      )}
    </main>
  );
}
