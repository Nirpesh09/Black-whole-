import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, KeyRound, Cpu, SlidersHorizontal, Code2, Trash2, Plus } from "lucide-react";
import {
  getAgentConfig,
  updateAgentConfig,
  listAgentSecrets,
  upsertAgentSecret,
  deleteAgentSecret,
} from "@/lib/agent-settings.functions";
import { useAgentContext } from "@/components/agent/agent-context";

export const Route = createFileRoute("/_authenticated/agent/settings")({
  component: SettingsRoute,
});

type TabId = "general" | "model" | "secrets" | "developer";
const TABS: { id: TabId; label: string; icon: typeof Cpu }[] = [
  { id: "general", label: "General", icon: SlidersHorizontal },
  { id: "model", label: "Model", icon: Cpu },
  { id: "secrets", label: "Secrets", icon: KeyRound },
  { id: "developer", label: "Developer", icon: Code2 },
];

type Config = {
  id: string;
  name: string;
  description: string | null;
  instructions: string | null;
  status: string;
  personality: string | null;
  reasoning_level: string | null;
  created_at: string;
  updated_at: string;
};

function card(): React.CSSProperties {
  return { borderColor: "#E5E5E0", background: "#FFFFFF" };
}

function SettingsRoute() {
  const [tab, setTab] = useState<TabId>("general");

  return (
    <div className="rounded-2xl border p-2 sm:p-5" style={card()}>
      <div className="mb-4 flex gap-1 overflow-x-auto border-b pb-2" style={{ borderColor: "#E5E5E0" }}>
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className="flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition"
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
      <div className="p-2">
        {tab === "general" && <GeneralTab />}
        {tab === "model" && <ModelTab />}
        {tab === "secrets" && <SecretsTab />}
        {tab === "developer" && <DeveloperTab />}
      </div>
    </div>
  );
}

function useConfig() {
  const { agentId } = useAgentContext();
  const getFn = useServerFn(getAgentConfig);
  const [config, setConfig] = useState<Config | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      try {
        setConfig((await getFn({ data: { agentId } })) as Config);
      } catch {
        /* ignore */
      } finally {
        setLoading(false);
      }
    })();
  }, [agentId, getFn]);
  return { agentId, config, setConfig, loading };
}

const inputCls = "w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-[#6366F1]";
const inputStyle: React.CSSProperties = { borderColor: "#E5E5E0", color: "#1A1A1A" };
const labelCls = "mb-1.5 block text-sm font-medium";

function GeneralTab() {
  const { agentId, config, loading } = useConfig();
  const updateFn = useServerFn(updateAgentConfig);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (config) {
      setName(config.name);
      setDescription(config.description ?? "");
      setInstructions(config.instructions ?? "");
    }
  }, [config]);

  if (loading) return <Spinner />;

  async function save() {
    setSaving(true);
    try {
      await updateFn({ data: { agentId, name, description, instructions } });
      toast.success("Agent updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <label className={labelCls} style={{ color: "#1A1A1A" }}>Agent name</label>
        <input className={inputCls} style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className={labelCls} style={{ color: "#1A1A1A" }}>Description</label>
        <input className={inputCls} style={inputStyle} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div>
        <label className={labelCls} style={{ color: "#1A1A1A" }}>System instructions</label>
        <textarea
          rows={5}
          className={`${inputCls} resize-y`}
          style={inputStyle}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="Tell the agent how it should behave…"
        />
        <p className="mt-1 text-xs" style={{ color: "#9A9A94" }}>
          These guide every conversation across all threads.
        </p>
      </div>
      <button
        onClick={save}
        disabled={saving}
        className="rounded-lg px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
        style={{ background: "#6366F1" }}
      >
        {saving ? "Saving…" : "Save changes"}
      </button>
    </div>
  );
}

function ModelTab() {
  const { agentId, config, loading } = useConfig();
  const updateFn = useServerFn(updateAgentConfig);
  const [personality, setPersonality] = useState("professional");
  const [reasoning, setReasoning] = useState("advanced");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (config) {
      setPersonality(config.personality ?? "professional");
      setReasoning(config.reasoning_level ?? "advanced");
    }
  }, [config]);

  if (loading) return <Spinner />;

  async function save() {
    setSaving(true);
    try {
      await updateFn({
        data: {
          agentId,
          personality: personality as never,
          reasoning_level: reasoning as never,
        },
      });
      toast.success("Model settings saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-xl space-y-5">
      <div className="rounded-xl border p-4" style={{ borderColor: "#E5E5E0", background: "#FAFAF8" }}>
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4" style={{ color: "#6366F1" }} />
          <span className="font-semibold" style={{ color: "#1A1A1A" }}>Google Gemini</span>
          <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: "rgba(22,163,74,0.12)", color: "#16A34A" }}>
            Active
          </span>
        </div>
        <p className="mt-1.5 text-xs" style={{ color: "#6B6B6B" }}>
          Powered by Gemini via the Lovable AI Gateway. Fast model for chat & actions, Pro model for
          code generation. No API key to manage.
        </p>
      </div>

      <div>
        <label className={labelCls} style={{ color: "#1A1A1A" }}>Personality</label>
        <select className={inputCls} style={inputStyle} value={personality} onChange={(e) => setPersonality(e.target.value)}>
          <option value="professional">Professional</option>
          <option value="friendly">Friendly</option>
          <option value="concise">Concise</option>
          <option value="playful">Playful</option>
        </select>
      </div>
      <div>
        <label className={labelCls} style={{ color: "#1A1A1A" }}>Reasoning level</label>
        <select className={inputCls} style={inputStyle} value={reasoning} onChange={(e) => setReasoning(e.target.value)}>
          <option value="basic">Basic — fastest</option>
          <option value="advanced">Advanced — balanced</option>
          <option value="expert">Expert — most thorough</option>
        </select>
      </div>
      <button
        onClick={save}
        disabled={saving}
        className="rounded-lg px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
        style={{ background: "#6366F1" }}
      >
        {saving ? "Saving…" : "Save changes"}
      </button>
    </div>
  );
}

type Secret = { id: string; secret_name: string; created_at: string };

function SecretsTab() {
  const { agentId } = useAgentContext();
  const listFn = useServerFn(listAgentSecrets);
  const upsertFn = useServerFn(upsertAgentSecret);
  const deleteFn = useServerFn(deleteAgentSecret);
  const [secrets, setSecrets] = useState<Secret[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);

  async function refresh() {
    try {
      setSecrets((await listFn({ data: { agentId } })) as Secret[]);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    (async () => {
      await refresh();
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId]);

  async function add() {
    if (!name.trim() || !value.trim()) return;
    setSaving(true);
    try {
      await upsertFn({ data: { agentId, name: name.trim(), value: value.trim() } });
      setName("");
      setValue("");
      await refresh();
      toast.success("Secret saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save secret");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    try {
      await deleteFn({ data: { secretId: id } });
      setSecrets((prev) => prev.filter((s) => s.id !== id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete");
    }
  }

  return (
    <div className="max-w-xl space-y-5">
      <p className="text-sm" style={{ color: "#6B6B6B" }}>
        Store keys your agent's connectors need. Values are write-only — they're never shown again
        after saving.
      </p>

      <div className="rounded-xl border p-4" style={{ borderColor: "#E5E5E0", background: "#FAFAF8" }}>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label className={labelCls} style={{ color: "#1A1A1A" }}>Name</label>
            <input
              className={inputCls}
              style={inputStyle}
              value={name}
              onChange={(e) => setName(e.target.value.toUpperCase())}
              placeholder="STRIPE_API_KEY"
            />
          </div>
          <div>
            <label className={labelCls} style={{ color: "#1A1A1A" }}>Value</label>
            <input
              type="password"
              className={inputCls}
              style={inputStyle}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="sk-…"
            />
          </div>
          <button
            onClick={add}
            disabled={saving}
            className="flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
            style={{ background: "#6366F1" }}
          >
            <Plus className="h-4 w-4" /> Add
          </button>
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : secrets.length === 0 ? (
        <p className="text-sm" style={{ color: "#9A9A94" }}>No secrets stored yet.</p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border" style={{ borderColor: "#E5E5E0" }}>
          {secrets.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4" style={{ color: "#6366F1" }} />
                <span className="font-mono text-sm" style={{ color: "#1A1A1A" }}>{s.secret_name}</span>
              </div>
              <button onClick={() => remove(s.id)} aria-label="Delete secret" className="p-1 text-[#9A9A94] hover:text-[#DC2626]">
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DeveloperTab() {
  const { config, loading } = useConfig();
  const updateFn = useServerFn(updateAgentConfig);
  const { agentId } = useAgentContext();
  const [status, setStatus] = useState("active");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (config) setStatus(config.status);
  }, [config]);

  if (loading || !config) return <Spinner />;

  async function toggleStatus() {
    const next = status === "active" ? "paused" : "active";
    setSaving(true);
    try {
      await updateFn({ data: { agentId, status: next as never } });
      setStatus(next);
      toast.success(next === "active" ? "Agent resumed" : "Agent paused");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="rounded-xl border p-4 text-sm" style={{ borderColor: "#E5E5E0", background: "#FAFAF8", color: "#6B6B6B" }}>
        <div className="grid grid-cols-2 gap-y-2">
          <span className="font-medium" style={{ color: "#1A1A1A" }}>Agent ID</span>
          <span className="truncate font-mono text-xs">{config.id}</span>
          <span className="font-medium" style={{ color: "#1A1A1A" }}>Created</span>
          <span>{new Date(config.created_at).toLocaleDateString()}</span>
          <span className="font-medium" style={{ color: "#1A1A1A" }}>Last updated</span>
          <span>{new Date(config.updated_at).toLocaleString()}</span>
          <span className="font-medium" style={{ color: "#1A1A1A" }}>Status</span>
          <span className="capitalize">{status}</span>
        </div>
      </div>
      <div className="flex items-center justify-between rounded-xl border p-4" style={{ borderColor: "#E5E5E0" }}>
        <div>
          <div className="font-semibold" style={{ color: "#1A1A1A" }}>
            {status === "active" ? "Pause agent" : "Resume agent"}
          </div>
          <p className="text-xs" style={{ color: "#6B6B6B" }}>
            {status === "active"
              ? "Temporarily stop the agent from running actions."
              : "Bring the agent back online."}
          </p>
        </div>
        <button
          onClick={toggleStatus}
          disabled={saving}
          className="rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-60"
          style={
            status === "active"
              ? { border: "1px solid #E5E5E0", color: "#DC2626", background: "#FFFFFF" }
              : { background: "#6366F1", color: "#FFFFFF" }
          }
        >
          {status === "active" ? "Pause" : "Resume"}
        </button>
      </div>
    </div>
  );
}

function Spinner() {
  return (
    <div className="flex justify-center py-10">
      <Loader2 className="h-6 w-6 animate-spin" style={{ color: "#6366F1" }} />
    </div>
  );
}
