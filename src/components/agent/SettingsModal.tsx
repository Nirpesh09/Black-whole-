import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  X,
  SlidersHorizontal,
  Users,
  UserCircle,
  MessageSquare,
  Shield,
  KeyRound,
  Code2,
  Cpu,
  Plus,
  Trash2,
  Play,
  Sun,
  Moon,
  Monitor,
  Check,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { supabase } from "@/integrations/supabase/client";
import {
  getAgentConfig,
  updateAgentConfig,
  listAgentSecrets,
  upsertAgentSecret,
  deleteAgentSecret,
} from "@/lib/agent-settings.functions";
import {
  getAgentSettings,
  updateAgentSettings,
  getActionLog,
} from "@/lib/agent-workspace.functions";
import { useAgentContext } from "./agent-context";

type TabId =
  | "general"
  | "sharing"
  | "personalization"
  | "channels"
  | "security"
  | "secrets"
  | "developer";

const TABS: { id: TabId; label: string; icon: typeof Cpu }[] = [
  { id: "general", label: "General", icon: SlidersHorizontal },
  { id: "sharing", label: "Sharing & access", icon: Users },
  { id: "personalization", label: "Personalization", icon: UserCircle },
  { id: "channels", label: "Channels", icon: MessageSquare },
  { id: "security", label: "Security", icon: Shield },
  { id: "secrets", label: "Secrets", icon: KeyRound },
  { id: "developer", label: "Developer", icon: Code2 },
];

const inputCls = "w-full rounded-lg border border-border bg-background/80 px-3 py-2 text-xs font-mono text-foreground outline-none focus:border-primary/50";
const inputStyle: React.CSSProperties = {};
const labelCls = "mb-1.5 block text-xs font-mono font-medium text-foreground";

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
type Settings = Record<string, unknown>;

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<TabId>("general");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      <div
        className="replit-panel relative z-10 flex h-[85vh] max-h-[720px] w-full max-w-4xl overflow-hidden rounded-2xl border border-border shadow-2xl"
        role="dialog"
        aria-modal="true"
      >
        {/* Sidebar tabs */}
        <div className="hidden w-56 shrink-0 flex-col border-r border-border p-3 sm:flex bg-background">
          <h2 className="px-2 pb-2 pt-1 font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Settings & Compute
          </h2>
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-mono font-medium transition ${
                tab === t.id
                  ? "bg-primary/15 text-primary border border-primary/25 font-semibold"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground border border-transparent"
              }`}
            >
              <t.icon className="h-4 w-4" /> {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex min-w-0 flex-1 flex-col bg-background">
          <div className="flex items-center justify-between border-b border-border px-5 py-3 bg-black/20">
            <span className="font-mono text-xs font-semibold text-foreground">
              {TABS.find((t) => t.id === tab)?.label}
            </span>
            <button onClick={onClose} aria-label="Close settings" className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-accent hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>
          {/* Mobile tab bar */}
          <div className="flex gap-1 overflow-x-auto border-b border-border px-3 py-2 sm:hidden bg-black/20">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-mono font-medium ${
                  tab === t.id ? "bg-primary/20 text-primary" : "text-muted-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto p-5">
            {tab === "general" && <GeneralTab />}
            {tab === "sharing" && <SharingTab />}
            {tab === "personalization" && <PersonalizationTab />}
            {tab === "channels" && <ChannelsTab />}
            {tab === "security" && <SecurityTab />}
            {tab === "secrets" && <SecretsTab />}
            {tab === "developer" && <DeveloperTab />}
          </div>
        </div>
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
  return { agentId, config, loading };
}

function useSettings() {
  const { agentId } = useAgentContext();
  const getFn = useServerFn(getAgentSettings);
  const [settings, setSettings] = useState<Settings>({});
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      try {
        setSettings((await getFn({ data: { agentId } })) as Settings);
      } catch {
        /* ignore */
      } finally {
        setLoading(false);
      }
    })();
  }, [agentId, getFn]);
  return { agentId, settings, setSettings, loading };
}

/* -------- General: models + voice + appearance -------- */
const MODEL_OPTIONS = [
  { value: "automatic", label: "Automatic" },
  { value: "warp-turbo", label: "Black Whole Turbo" },
  { value: "warp-pro", label: "Black Whole Pro" },
];
const VOICES = [
  { value: "aria", label: "Aria", sample: "Hi, I'm Aria — your agent's voice." },
  { value: "atlas", label: "Atlas", sample: "Hello, Atlas here, ready to help." },
  { value: "nova", label: "Nova", sample: "Hey there, this is Nova speaking." },
];
const APPEARANCES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "system", label: "System", icon: Monitor },
  { value: "dark", label: "Dark", icon: Moon },
];

function GeneralTab() {
  const { agentId, settings, setSettings, loading } = useSettings();
  const saveFn = useServerFn(updateAgentSettings);

  const chatModel = (settings.chat_model as string) ?? "automatic";
  const autoModel = (settings.automations_model as string) ?? "automatic";
  const voice = (settings.voice as string) ?? "aria";
  const appearance = (settings.appearance as string) ?? "light";

  async function patch(p: Settings, label: string) {
    const previous = settings;
    setSettings((prev) => ({ ...prev, ...p }));
    try {
      await saveFn({ data: { agentId, patch: p } });
      toast.success(label);
    } catch (e) {
      setSettings(previous);
      toast.error(e instanceof Error ? e.message : "Could not save");
    }
  }

  function preview(v: string) {
    const sample = VOICES.find((x) => x.value === v)?.sample ?? "Preview";
    try {
      window.speechSynthesis?.cancel();
      const u = new SpeechSynthesisUtterance(sample);
      window.speechSynthesis?.speak(u);
    } catch {
      toast.info("Voice preview isn't supported in this browser.");
    }
  }

  if (loading)
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    );

  return (
    <div className="max-w-2xl space-y-6">
      {/* AI Model */}
      <section>
        <div className="mb-3 flex items-center gap-2">
          <Cpu className="h-4 w-4" style={{ color: "#6366F1" }} />
          <h3 className="text-sm font-bold" style={{ color: "#1A1A1A" }}>AI Model</h3>
          <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: "rgba(99,102,241,0.12)", color: "#6366F1" }}>
            Builder
          </span>
        </div>
        <div className="space-y-4">
          <div>
            <label className={labelCls} style={{ color: "#1A1A1A" }}>Chat model</label>
            <select
              className={inputCls}
              style={inputStyle}
              value={chatModel}
              onChange={(e) => patch({ chat_model: e.target.value }, "Chat model updated")}
            >
              {MODEL_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
            <p className="mt-1 text-xs" style={{ color: "#9A9A94" }}>
              Used while chatting with the agent, including any tools it runs in the conversation.
            </p>
          </div>
          <div>
            <label className={labelCls} style={{ color: "#1A1A1A" }}>Automations model</label>
            <select
              className={inputCls}
              style={inputStyle}
              value={autoModel}
              onChange={(e) => patch({ automations_model: e.target.value }, "Automation model updated")}
            >
              {MODEL_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
            <p className="mt-1 text-xs" style={{ color: "#9A9A94" }}>
              Used when the agent works on its own: scheduled runs, triggers, and background automations.
            </p>
          </div>
        </div>
      </section>

      {/* Voice */}
      <section>
        <label className={labelCls} style={{ color: "#1A1A1A" }}>Voice</label>
        <div className="flex items-center gap-2">
          <select
            className={inputCls}
            style={inputStyle}
            value={voice}
            onChange={(e) => patch({ voice: e.target.value }, "Voice updated")}
          >
            {VOICES.map((v) => (
              <option key={v.value} value={v.value}>{v.label}</option>
            ))}
          </select>
          <button
            onClick={() => preview(voice)}
            aria-label="Preview voice"
            className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition hover:bg-[#F3F3F1]"
            style={{ border: "1px solid #E5E5E0", color: "#1A1A1A" }}
          >
            <Play className="h-4 w-4" style={{ color: "#6366F1" }} /> Preview
          </button>
        </div>
      </section>

      {/* Appearance */}
      <section>
        <label className={labelCls} style={{ color: "#1A1A1A" }}>Appearance</label>
        <div className="grid grid-cols-3 gap-3">
          {APPEARANCES.map((a) => {
            const Icon = a.icon;
            const active = appearance === a.value;
            return (
              <button
                key={a.value}
                onClick={() => patch({ appearance: a.value }, "Appearance updated")}
                className="relative rounded-xl border p-3 text-left transition"
                style={{ borderColor: active ? "#6366F1" : "#E5E5E0", background: "#FAFAF8" }}
              >
                <div
                  className="mb-2 h-12 rounded-lg border"
                  style={{
                    borderColor: "#E5E5E0",
                    background:
                      a.value === "dark" ? "#1A1A1A" : a.value === "system" ? "linear-gradient(90deg,#FFFFFF 50%,#1A1A1A 50%)" : "#FFFFFF",
                  }}
                />
                <div className="flex items-center gap-1.5 text-sm font-medium" style={{ color: "#1A1A1A" }}>
                  <Icon className="h-3.5 w-3.5" /> {a.label}
                </div>
                {active && (
                  <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full" style={{ background: "#6366F1" }}>
                    <Check className="h-3 w-3 text-foreground" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/* -------- Sharing & access -------- */
type Invite = { email: string; role: string };
function SharingTab() {
  const { agentId, settings, setSettings, loading } = useSettings();
  const saveFn = useServerFn(updateAgentSettings);
  const [ownerEmail, setOwnerEmail] = useState<string>("");
  const [email, setEmail] = useState("");
  const invites = (settings.invites as Invite[]) ?? [];

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      setOwnerEmail(data.user?.email ?? "you");
    })();
  }, []);

  async function persist(next: Invite[]) {
    setSettings((prev) => ({ ...prev, invites: next }));
    try {
      await saveFn({ data: { agentId, patch: { invites: next } } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    }
  }

  async function invite() {
    const e = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return toast.error("Enter a valid email");
    if (invites.some((i) => i.email === e)) return toast.error("Already invited");
    await persist([...invites, { email: e, role: "Viewer" }]);
    setEmail("");
    toast.success(`Invited ${e}`);
  }

  if (loading)
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    );

  return (
    <div className="max-w-2xl space-y-4">
      <p className="text-sm" style={{ color: "#6B6B6B" }}>
        People with access to this agent.
      </p>
      <div className="flex items-center gap-2">
        <input
          className={inputCls}
          style={inputStyle}
          placeholder="teammate@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && invite()}
        />
        <button
          onClick={invite}
          className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-foreground"
          style={{ background: "#6366F1" }}
        >
          <Plus className="h-4 w-4" /> Invite
        </button>
      </div>

      <ul className="divide-y overflow-hidden rounded-xl border" style={{ borderColor: "#E5E5E0" }}>
        <li className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <UserCircle className="h-5 w-5" style={{ color: "#6366F1" }} />
            <span className="truncate text-sm" style={{ color: "#1A1A1A" }}>{ownerEmail}</span>
          </div>
          <span className="rounded-md px-2 py-1 text-xs font-medium" style={{ background: "#F3F3F1", color: "#6B6B6B" }}>Owner</span>
        </li>
        {invites.map((i) => (
          <li key={i.email} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <UserCircle className="h-5 w-5" style={{ color: "#9A9A94" }} />
              <span className="truncate text-sm" style={{ color: "#1A1A1A" }}>{i.email}</span>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={i.role}
                onChange={(e) =>
                  persist(invites.map((x) => (x.email === i.email ? { ...x, role: e.target.value } : x)))
                }
                className="rounded-md border px-2 py-1 text-xs outline-none"
                style={inputStyle}
              >
                <option>Owner</option>
                <option>Editor</option>
                <option>Viewer</option>
              </select>
              <button
                onClick={() => persist(invites.filter((x) => x.email !== i.email))}
                aria-label="Remove access"
                className="p-1 text-[#9A9A94] hover:text-[#DC2626]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* -------- Personalization -------- */
function PersonalizationTab() {
  const { agentId, config, loading } = useConfig();
  const updateFn = useServerFn(updateAgentConfig);
  const { settings, setSettings } = useSettings();
  const saveSettings = useServerFn(updateAgentSettings);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [personality, setPersonality] = useState("professional");
  const [saving, setSaving] = useState(false);
  const avatar = (settings.avatar as string) ?? "🤖";

  useEffect(() => {
    if (config) {
      setName(config.name);
      setDescription(config.description ?? "");
      setPersonality(config.personality ?? "professional");
    }
  }, [config]);

  if (loading)
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    );

  async function save() {
    setSaving(true);
    try {
      await updateFn({ data: { agentId, name, description, personality: personality as never } });
      toast.success("Personalization saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  async function pickAvatar(emoji: string) {
    setSettings((prev) => ({ ...prev, avatar: emoji }));
    try {
      await saveSettings({ data: { agentId, patch: { avatar: emoji } } });
      toast.success("Avatar updated");
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <label className={labelCls} style={{ color: "#1A1A1A" }}>Avatar</label>
        <div className="flex flex-wrap gap-2">
          {["🤖", "✨", "🚀", "🧠", "🦾", "🌐", "⚡", "🛰️"].map((e) => (
            <button
              key={e}
              onClick={() => pickAvatar(e)}
              className="grid h-11 w-11 place-items-center rounded-xl border text-xl transition"
              style={{ borderColor: avatar === e ? "#6366F1" : "#E5E5E0", background: "#FAFAF8" }}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className={labelCls} style={{ color: "#1A1A1A" }}>Agent name</label>
        <input className={inputCls} style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className={labelCls} style={{ color: "#1A1A1A" }}>Description</label>
        <input className={inputCls} style={inputStyle} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div>
        <label className={labelCls} style={{ color: "#1A1A1A" }}>Personality / tone</label>
        <select className={inputCls} style={inputStyle} value={personality} onChange={(e) => setPersonality(e.target.value)}>
          <option value="professional">Professional</option>
          <option value="friendly">Friendly</option>
          <option value="concise">Concise</option>
          <option value="playful">Playful</option>
        </select>
      </div>
      <button
        onClick={save}
        disabled={saving}
        className="rounded-lg px-4 py-2 text-sm font-semibold text-foreground transition hover:opacity-90 disabled:opacity-60"
        style={{ background: "#6366F1" }}
      >
        {saving ? "Saving…" : "Save changes"}
      </button>
    </div>
  );
}

/* -------- Channels -------- */
const CHANNELS = [
  { key: "whatsapp", label: "WhatsApp", emoji: "🟢" },
  { key: "telegram", label: "Telegram", emoji: "✈️" },
  { key: "imessage", label: "iMessage", emoji: "💬" },
  { key: "slack", label: "Slack", emoji: "💼" },
];
function ChannelsTab() {
  const { agentId, settings, setSettings, loading } = useSettings();
  const saveFn = useServerFn(updateAgentSettings);
  const channels = (settings.channels as Record<string, boolean>) ?? {};

  async function toggle(key: string) {
    const next = { ...channels, [key]: !channels[key] };
    setSettings((prev) => ({ ...prev, channels: next }));
    try {
      await saveFn({ data: { agentId, patch: { channels: next } } });
      toast.success(`${CHANNELS.find((c) => c.key === key)?.label} ${next[key] ? "enabled" : "disabled"}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    }
  }

  if (loading)
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    );

  return (
    <div className="max-w-2xl space-y-3">
      <p className="text-sm" style={{ color: "#6B6B6B" }}>
        Continue conversations with your agent on these channels.
      </p>
      {CHANNELS.map((c) => {
        const on = !!channels[c.key];
        return (
          <div key={c.key} className="flex items-center justify-between rounded-xl border p-4" style={{ borderColor: "#E5E5E0", background: "#FAFAF8" }}>
            <span className="flex items-center gap-2 font-medium" style={{ color: "#1A1A1A" }}>
              <span className="text-lg">{c.emoji}</span> {c.label}
            </span>
            <button
              onClick={() => toggle(c.key)}
              role="switch"
              aria-checked={on}
              aria-label={`Toggle ${c.label}`}
              className="relative h-6 w-11 shrink-0 rounded-full transition"
              style={{ background: on ? "#6366F1" : "#D4D4CE" }}
            >
              <span className="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all" style={{ left: on ? "22px" : "2px" }} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/* -------- Security -------- */
type LogRow = {
  id: string;
  tool_name: string;
  success: boolean;
  error_message: string | null;
  executed_at: string;
};
function SecurityTab() {
  const navigate = useNavigate();
  const { agentId } = useAgentContext();
  const logFn = useServerFn(getActionLog);
  const [log, setLog] = useState<LogRow[]>([]);
  const [showLog, setShowLog] = useState(false);
  const [loading, setLoading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function loadLog() {
    setShowLog(true);
    setLoading(true);
    try {
      setLog((await logFn({ data: { agentId } })) as LogRow[]);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }

  async function signOutAll() {
    setSigningOut(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: "global" });
      if (error) throw error;
      toast.success("Signed out of all devices");
      navigate({ to: "/", replace: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not sign out");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div className="rounded-xl border p-4" style={{ borderColor: "#E5E5E0", background: "#FAFAF8" }}>
        <div className="font-semibold" style={{ color: "#1A1A1A" }}>Session management</div>
        <p className="mb-3 mt-0.5 text-xs" style={{ color: "#6B6B6B" }}>
          Sign out everywhere this account is currently active.
        </p>
        <button
          onClick={signOutAll}
          disabled={signingOut}
          className="rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-60"
          style={{ border: "1px solid #E5E5E0", color: "#DC2626", background: "#FFFFFF" }}
        >
          {signingOut ? "Signing out…" : "Sign out all devices"}
        </button>
      </div>

      <div className="rounded-xl border p-4" style={{ borderColor: "#E5E5E0" }}>
        <div className="flex items-center justify-between">
          <div>
            <div className="font-semibold" style={{ color: "#1A1A1A" }}>API access log</div>
            <p className="text-xs" style={{ color: "#6B6B6B" }}>Every real tool call this agent made.</p>
          </div>
          {!showLog && (
            <button onClick={loadLog} className="rounded-lg px-3 py-1.5 text-sm font-semibold" style={{ background: "#6366F1", color: "#FFFFFF" }}>
              View log
            </button>
          )}
        </div>
        {showLog &&
          (loading ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : log.length === 0 ? (
            <p className="mt-3 text-sm" style={{ color: "#9A9A94" }}>No tool calls recorded yet.</p>
          ) : (
            <ul className="mt-3 divide-y overflow-hidden rounded-lg border" style={{ borderColor: "#E5E5E0" }}>
              {log.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: r.success ? "#16A34A" : "#DC2626" }}
                    />
                    <span className="truncate font-mono text-xs" style={{ color: "#1A1A1A" }}>{r.tool_name}</span>
                  </span>
                  <span className="shrink-0 text-xs" style={{ color: "#9A9A94" }}>
                    {new Date(r.executed_at).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </div>
  );
}

/* -------- Secrets (existing content) -------- */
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
  const lastFetchedId = useRef<string | null>(null);

  async function refresh() {
    try {
      setSecrets((await listFn({ data: { agentId } })) as Secret[]);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    if (lastFetchedId.current === agentId) return;
    lastFetchedId.current = agentId;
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
    <div className="max-w-2xl space-y-5">
      <p className="text-sm" style={{ color: "#6B6B6B" }}>
        Store keys your agent's connectors need. Values are write-only — never shown again after saving.
      </p>
      <div className="rounded-xl border p-4" style={{ borderColor: "#E5E5E0", background: "#FAFAF8" }}>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label className={labelCls} style={{ color: "#1A1A1A" }}>Name</label>
            <input className={inputCls} style={inputStyle} value={name} onChange={(e) => setName(e.target.value.toUpperCase())} placeholder="STRIPE_API_KEY" />
          </div>
          <div>
            <label className={labelCls} style={{ color: "#1A1A1A" }}>Value</label>
            <input type="password" className={inputCls} style={inputStyle} value={value} onChange={(e) => setValue(e.target.value)} placeholder="sk-…" />
          </div>
          <button onClick={add} disabled={saving} className="flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-foreground transition hover:opacity-90 disabled:opacity-60" style={{ background: "#6366F1" }}>
            <Plus className="h-4 w-4" /> Add
          </button>
        </div>
      </div>
      {loading ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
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

/* -------- Developer (kept as-is) -------- */
function DeveloperTab() {
  const { config, loading, agentId } = useConfig();
  const updateFn = useServerFn(updateAgentConfig);
  const [status, setStatus] = useState("active");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (config) setStatus(config.status);
  }, [config]);

  if (loading || !config)
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    );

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
    <div className="max-w-2xl space-y-4">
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
            {status === "active" ? "Temporarily stop the agent from running actions." : "Bring the agent back online."}
          </p>
        </div>
        <button
          onClick={toggleStatus}
          disabled={saving}
          className="rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-60"
          style={status === "active" ? { border: "1px solid #E5E5E0", color: "#DC2626", background: "#FFFFFF" } : { background: "#6366F1", color: "#FFFFFF" }}
        >
          {status === "active" ? "Pause" : "Resume"}
        </button>
      </div>
    </div>
  );
}
