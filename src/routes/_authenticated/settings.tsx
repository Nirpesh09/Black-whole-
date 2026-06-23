import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  User,
  CreditCard,
  KeyRound,
  Palette,
  ArrowLeft,
  Sparkles,
  Check,
  Gift,
  CalendarDays,
  Hammer,
  Coins,
  ArrowDownRight,
  ArrowUpRight,
} from "lucide-react";
import { CosmicBackground } from "@/components/cosmic/cosmic-background";
import { CosmicWordmark } from "@/components/cosmic/cosmic-logo";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { updateProfile, setPlan, getLedger } from "@/lib/user.functions";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — Cosmic AI" }] }),
  component: SettingsPage,
});

const TABS = [
  { id: "account", label: "Account", icon: User },
  { id: "billing", label: "Billing", icon: CreditCard },
  { id: "keys", label: "API Keys", icon: KeyRound },
  { id: "appearance", label: "Appearance", icon: Palette },
] as const;

type TabId = (typeof TABS)[number]["id"];

function SettingsPage() {
  const [tab, setTab] = useState<TabId>("account");
  const { data: me } = useMe();

  return (
    <div className="relative min-h-screen">
      <CosmicBackground />
      <header className="flex items-center justify-between px-6 py-5">
        <Link to="/">
          <CosmicWordmark />
        </Link>
        <Link
          to="/"
          className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 md:flex-row">
        {/* Sidebar */}
        <aside className="md:w-56 shrink-0">
          <h1 className="mb-4 px-2 font-display text-2xl font-semibold">Settings</h1>
          <nav className="flex gap-1 overflow-x-auto md:flex-col">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm transition-colors ${
                  tab === t.id
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                }`}
              >
                <t.icon className="h-4 w-4" /> {t.label}
              </button>
            ))}
          </nav>
        </aside>

        {/* Content */}
        <div className="min-w-0 flex-1">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-border/60 bg-card/50 p-6 backdrop-blur"
          >
            {tab === "account" && <AccountTab />}
            {tab === "billing" && <BillingTab plan={me?.profile?.plan ?? "free"} balance={me?.credits?.balance ?? 0} />}
            {tab === "keys" && <KeysTab />}
            {tab === "appearance" && <AppearanceTab />}
          </motion.div>
        </div>
      </main>
    </div>
  );
}

function AccountTab() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const update = useServerFn(updateProfile);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (me?.profile?.display_name) setName(me.profile.display_name);
  }, [me?.profile?.display_name]);

  async function save() {
    setSaving(true);
    try {
      await update({ data: { display_name: name } });
      qc.invalidateQueries({ queryKey: ["me"] });
      toast.success("Profile updated");
    } catch {
      toast.error("Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-semibold">Account</h2>
        <p className="text-sm text-muted-foreground">Manage your Cosmic profile.</p>
      </div>
      <div className="max-w-sm space-y-2">
        <label className="text-sm font-medium">Display name</label>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <button
        onClick={save}
        disabled={saving}
        className="rounded-lg bg-gradient-cosmic px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
      >
        {saving ? "Saving…" : "Save changes"}
      </button>
    </div>
  );
}

function BillingTab({ plan, balance }: { plan: string; balance: number }) {
  const qc = useQueryClient();
  const setPlanFn = useServerFn(setPlan);
  const ledgerQ = useQuery({ queryKey: ["ledger"], queryFn: () => getLedger() });

  async function changePlan(p: "free" | "pro") {
    await setPlanFn({ data: { plan: p } });
    qc.invalidateQueries({ queryKey: ["me"] });
    toast.success(p === "pro" ? "Welcome to Pro! 🚀" : "Switched to Free plan");
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold">Billing & Credits</h2>
        <p className="text-sm text-muted-foreground">
          You have <span className="font-medium text-foreground">{balance} credits</span>. Get 5 free credits daily.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className={`rounded-xl border p-5 ${plan === "free" ? "border-primary/50" : "border-border/60"}`}>
          <div className="font-display text-lg font-semibold">Free</div>
          <p className="mt-1 text-sm text-muted-foreground">5 daily credits · Cosmic badge on sites</p>
          <button
            disabled={plan === "free"}
            onClick={() => changePlan("free")}
            className="mt-4 w-full rounded-lg border border-border bg-card py-2 text-sm font-medium disabled:opacity-50"
          >
            {plan === "free" ? "Current plan" : "Switch to Free"}
          </button>
        </div>
        <div className={`relative rounded-xl border p-5 ${plan === "pro" ? "border-accent/60" : "border-primary/40"}`}>
          <div className="flex items-center gap-2 font-display text-lg font-semibold">
            Pro <Sparkles className="h-4 w-4 text-accent" />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">More credits · Remove Cosmic badge · Priority builds</p>
          <button
            disabled={plan === "pro"}
            onClick={() => changePlan("pro")}
            className="mt-4 w-full rounded-lg bg-gradient-cosmic py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {plan === "pro" ? "Current plan" : "Upgrade to Pro"}
          </button>
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-medium">Recent credit activity</h3>
        <div className="rounded-xl border border-border/60 divide-y divide-border/60">
          {ledgerQ.data?.length ? (
            ledgerQ.data.map((l) => (
              <div key={l.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span className="text-muted-foreground">{l.reason}</span>
                <span className={l.delta > 0 ? "text-accent" : "text-destructive"}>
                  {l.delta > 0 ? "+" : ""}
                  {l.delta}
                </span>
              </div>
            ))
          ) : (
            <div className="px-4 py-3 text-sm text-muted-foreground">No activity yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function KeysTab() {
  const [key, setKey] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("cosmic_user_ai_key");
    if (stored) setKey(stored);
  }, []);

  function save() {
    if (key.trim()) {
      localStorage.setItem("cosmic_user_ai_key", key.trim());
    } else {
      localStorage.removeItem("cosmic_user_ai_key");
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
    toast.success("API key saved");
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-semibold">API Keys</h2>
        <p className="text-sm text-muted-foreground">
          Cosmic uses its own built-in AI by default. Optionally add your own key for higher limits.
        </p>
      </div>
      <div className="max-w-md space-y-2">
        <label className="text-sm font-medium">Your AI provider key</label>
        <Input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="sk-..."
        />
        <p className="text-xs text-muted-foreground">Stored locally in your browser.</p>
      </div>
      <button
        onClick={save}
        className="flex items-center gap-2 rounded-lg bg-gradient-cosmic px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
      >
        {saved ? <Check className="h-4 w-4" /> : <KeyRound className="h-4 w-4" />}
        {saved ? "Saved" : "Save key"}
      </button>
    </div>
  );
}

function AppearanceTab() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-semibold">Appearance</h2>
        <p className="text-sm text-muted-foreground">Cosmic AI is designed for a premium dark experience.</p>
      </div>
      <div className="flex items-center gap-4 rounded-xl border border-primary/40 bg-card/40 p-4">
        <div className="h-16 w-24 rounded-lg bg-gradient-cosmic" />
        <div>
          <div className="flex items-center gap-2 font-medium">
            Cosmic Dark <Check className="h-4 w-4 text-accent" />
          </div>
          <p className="text-sm text-muted-foreground">Deep black with cosmic violet & cyan accents.</p>
        </div>
      </div>
    </div>
  );
}
