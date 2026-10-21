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
  Users,
  Copy,
  Share2,
  ShieldCheck,
  Bot,
  Github,
  Rocket,
  Bell,
  Database,
  Infinity as InfinityIcon,
} from "lucide-react";
import { WarpWordmark } from "@/components/WarpLogo";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { useSubscription } from "@/hooks/useSubscription";
import { updateProfile, getLedger, getReferralInfo } from "@/lib/user.functions";
import { SecurityTab } from "@/components/settings/SecurityTab";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ProviderModal } from "@/components/agent/ProviderModal";
import { Switch } from "@/components/ui/switch";
import { getByokPreference, setByokPreference } from "@/lib/provider-connections.functions";
import { GithubDialog, useGithubStatus } from "@/components/github/GithubDialog";
import { useBuildPreferences } from "@/hooks/use-build-preferences";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — Black Whole" }] }),
  component: SettingsPage,
});

const TABS = [
  { id: "account", label: "Account", icon: User },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "billing", label: "Billing", icon: CreditCard },
  { id: "providers", label: "AI Providers", icon: KeyRound },
  { id: "build", label: "Build defaults", icon: Bot },
  { id: "source", label: "GitHub", icon: Github },
  { id: "publishing", label: "Publishing", icon: Rocket },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "data", label: "Data & privacy", icon: Database },
  { id: "invite", label: "Invite & Earn", icon: Gift },
] as const;


type TabId = (typeof TABS)[number]["id"];


function SettingsPage() {
  const [tab, setTab] = useState<TabId>("account");
  const { data: me } = useMe();
  // The subscriptions table is the canonical source of truth for the plan
  // (the Stripe webhook writes it); profile.plan is a cached mirror that used
  // to drift for accounts without a profiles row (audit finding #3).
  const sub = useSubscription();

  return (
    <div className="workspace-root relative min-h-screen bg-background text-foreground">
      <div className="fixed inset-0 bg-background" aria-hidden="true" />
      <header className="flex items-center justify-between px-6 py-5">
        <Link to="/dashboard">
          <WarpWordmark />
        </Link>
        <Link
          to="/dashboard"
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
            className="studio-panel rounded-2xl p-6"
          >
            {tab === "account" && <AccountTab />}
            {tab === "security" && <SecurityTab />}
            {tab === "billing" && (
              <BillingTab
                plan={
                  sub.isPro
                    ? sub.subscription?.plan ?? "pro"
                    : me?.profile?.plan === "pro" || me?.profile?.plan === "premium"
                      ? me?.profile?.plan ?? "free"
                      : "free"
                }
                balance={me?.credits?.balance ?? 0}
              />
            )}
            {tab === "invite" && <InviteTab />}
            {tab === "providers" && <ProvidersTab />}
            {tab === "build" && <BuildDefaultsTab />}
            {tab === "source" && <SourceControlTab />}
            {tab === "publishing" && <PublishingTab />}
            {tab === "notifications" && <NotificationsTab />}
            {tab === "appearance" && <AppearanceTab />}
            {tab === "data" && <DataPrivacyTab />}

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
        <p className="text-sm text-muted-foreground">Manage your Black Whole profile.</p>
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
  const ledgerQ = useQuery({ queryKey: ["ledger"], queryFn: () => getLedger() });

  const ledger = ledgerQ.data ?? [];
  const earned = ledger.filter((l) => l.delta > 0).reduce((s, l) => s + l.delta, 0);
  const spent = ledger.filter((l) => l.delta < 0).reduce((s, l) => s + Math.abs(l.delta), 0);


  function entryMeta(reason: string, delta: number) {
    if (delta < 0) return { Icon: Hammer, tint: "text-destructive", bg: "bg-destructive/10" };
    if (reason.toLowerCase().includes("welcome"))
      return { Icon: Gift, tint: "text-accent", bg: "bg-accent/10" };
    if (reason.toLowerCase().includes("daily"))
      return { Icon: CalendarDays, tint: "text-primary", bg: "bg-primary/10" };
    return { Icon: Coins, tint: "text-accent", bg: "bg-accent/10" };
  }

  function fmtDate(iso: string) {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
      " · " +
      d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold">Plan & billing</h2>
        <p className="text-sm text-muted-foreground">
          {plan === "premium"
            ? "Your Premium plan includes 1,000 build credits every month. Questions and edits cost 1 credit, builds 2, deep builds 4 — failed runs are refunded automatically."
            : plan === "pro"
              ? "Your Pro plan includes 300 build credits every month. Questions and edits cost 1 credit, builds 2, deep builds 4 — failed runs are refunded automatically."
              : "The Free plan includes 25 build credits every month on Black Whole's own capacity — no API key needed. You can also build on your own provider key from the AI Providers tab."}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-primary/40 bg-gradient-to-br from-primary/10 to-transparent p-4">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" /> Build credits
          </div>
          <div className="mt-1 font-display text-2xl font-semibold">{balance}</div>
          <div className="text-[11px] text-muted-foreground">available right now</div>
        </div>
        <div className="rounded-xl border border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarDays className="h-3.5 w-3.5 text-primary" /> Included monthly
          </div>
          <div className="mt-1 font-display text-2xl font-semibold">
            {plan === "premium" ? "1,000" : plan === "pro" ? "300" : "25"}
          </div>
          <div className="text-[11px] text-muted-foreground">tops up on the 1st</div>
        </div>
        <div className="rounded-xl border border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <InfinityIcon className="h-3.5 w-3.5 text-accent" /> Top-ups
          </div>
          <div className="mt-1 font-display text-2xl font-semibold">∞</div>
          <div className="text-[11px] text-muted-foreground">bought credits never expire</div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className={`rounded-xl border p-5 ${plan === "free" ? "border-primary/50" : "border-border/60"}`}>
          <div className="font-display text-lg font-semibold">Free</div>
          <p className="mt-1 text-sm text-muted-foreground">
            25 build credits/mo · 3 websites · Black Whole badge on sites
          </p>
          <button
            disabled
            className="mt-4 w-full rounded-lg border border-border bg-card py-2 text-sm font-medium disabled:opacity-50"
          >
            {plan === "free" ? "Current plan" : "Switch to Free"}
          </button>
        </div>
        <div className={`rounded-xl border p-5 ${plan === "pro" ? "border-accent/60" : "border-border/60"}`}>
          <div className="flex items-center gap-2 font-display text-lg font-semibold">
            Pro <Sparkles className="h-4 w-4 text-accent" />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">300 build credits/mo · Remove badge · Priority builds</p>
          <button
            disabled={plan === "pro" || plan === "premium"}
            onClick={() => { window.location.href = "/pricing"; }}
            className="mt-4 w-full rounded-lg bg-gradient-cosmic py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {plan === "pro" ? "Current plan" : "Upgrade to Pro"}
          </button>
        </div>
        <div className={`rounded-xl border p-5 ${plan === "premium" ? "border-primary/50 bg-gradient-to-br from-primary/10 to-transparent" : "border-primary/40"}`}>
          <div className="flex items-center gap-2 font-display text-lg font-semibold">
            Premium <Sparkles className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Everything in Pro · 1,000 build credits/mo · Top up any time</p>
          <button
            disabled={plan === "premium"}
            onClick={() => { window.location.href = "/pricing"; }}
            className="mt-4 w-full rounded-lg bg-gradient-cosmic py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {plan === "premium" ? "Current plan" : "Upgrade to Premium"}
          </button>
        </div>
      </div>

      {/* Credit ledger */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-medium">Activity</h3>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1 text-accent">
              <ArrowUpRight className="h-3.5 w-3.5" /> {earned} earned
            </span>
            <span className="flex items-center gap-1 text-destructive">
              <ArrowDownRight className="h-3.5 w-3.5" /> {spent} spent
            </span>
          </div>
        </div>
        <div className="overflow-hidden rounded-xl border border-border/60 divide-y divide-border/60">
          {ledger.length ? (
            ledger.map((l) => {
              const { Icon, tint, bg } = entryMeta(l.reason, l.delta);
              return (
                <div key={l.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${bg} ${tint}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{l.reason}</div>
                    <div className="text-xs text-muted-foreground">{fmtDate(l.created_at)}</div>
                  </div>
                  <span className={`font-mono font-medium ${l.delta > 0 ? "text-accent" : "text-destructive"}`}>
                    {l.delta > 0 ? "+" : ""}
                    {l.delta}
                  </span>
                </div>
              );
            })
          ) : (
            <div className="px-4 py-3 text-sm text-muted-foreground">No activity yet.</div>
          )}
        </div>
      </div>
    </div>
  );

}

function InviteTab() {
  const infoQ = useQuery({ queryKey: ["referral"], queryFn: () => getReferralInfo() });
  const [copied, setCopied] = useState(false);
  const info = infoQ.data;

  const link =
    info?.code && typeof window !== "undefined"
      ? `${window.location.origin}/auth?ref=${info.code}`
      : "";

  function copy() {
    if (!link) return;
    navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
    toast.success("Invite link copied!");
  }

  async function share() {
    if (!link) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Build websites with Black Whole",
          text: `Join me on Black Whole and we both get ${info?.bonus ?? 1} free Ultra run${(info?.bonus ?? 1) > 1 ? 's' : ''}!`,
          url: link,
        });
      } catch {
        /* cancelled */
      }
    } else {
      copy();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold">Invite & Earn</h2>
        <p className="text-sm text-muted-foreground">
          Share your link. When a friend signs up, you{" "}
          <span className="font-medium text-foreground">both get {info?.bonus ?? 1} free Ultra run{(info?.bonus ?? 1) > 1 ? "s" : ""}</span> for frontier models.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
        <div className="rounded-xl border border-primary/40 bg-gradient-to-br from-primary/10 to-transparent p-4">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Users className="h-3.5 w-3.5 text-primary" /> Friends invited
          </div>
          <div className="mt-1 font-display text-2xl font-semibold">{info?.invitedCount ?? 0}</div>
        </div>
        <div className="rounded-xl border border-border/60 bg-card/40 p-4">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Gift className="h-3.5 w-3.5 text-accent" /> Credits earned
          </div>
          <div className="mt-1 font-display text-2xl font-semibold">
            {(info?.invitedCount ?? 0) * (info?.bonus ?? 10)}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Your referral link</label>
        <div className="flex gap-2">
          <Input readOnly value={link} className="font-mono text-xs" />
          <button
            onClick={copy}
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium hover:bg-secondary"
          >
            {copied ? <Check className="h-4 w-4 text-accent" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Your code: <span className="font-mono text-foreground">{info?.code ?? "…"}</span>
        </p>
      </div>

      <button
        onClick={share}
        className="flex items-center gap-2 rounded-xl bg-gradient-cosmic px-5 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
      >
        <Share2 className="h-4 w-4" /> Share invite
      </button>
    </div>
  );
}


function ProvidersTab() {
  const [open, setOpen] = useState(false);
  const getByok = useServerFn(getByokPreference);
  const setByok = useServerFn(setByokPreference);
  const { data: byok, refetch: refetchByok } = useQuery({
    queryKey: ["byok-preference"],
    queryFn: () => getByok(),
  });
  const byokEnabled = byok?.enabled === true;
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-semibold">AI Providers</h2>
        <p className="text-sm text-muted-foreground">
          Connect and verify your own provider. Keys are encrypted before storage and never returned to your browser.
        </p>
      </div>
      <Button onClick={() => setOpen(true)}><KeyRound /> Manage provider connections</Button>
      <ProviderModal open={open} onClose={() => setOpen(false)} />
      <div className="rounded-lg border border-border p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold">Advanced — use my own keys for builds</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Off (default): Black Whole&rsquo;s built-in capacity builds for you, and runs use your
              build credits. On: builds run on the provider keys you have connected instead, and do
              not use build credits — your provider bills that usage to you.
            </p>
          </div>
          <Switch
            checked={byokEnabled}
            onCheckedChange={async (v) => {
              await setByok({ data: { enabled: v } });
              await refetchByok();
              toast.success(
                v
                  ? "Your connected keys will serve your builds"
                  : "Black Whole's capacity will serve your builds",
              );
            }}
          />
        </div>
      </div>
    </div>
  );
}

function BuildDefaultsTab() {
  const { mode, setMode, reasoning, setReasoning } = useBuildPreferences();
  return (
    <div className="space-y-6">
      <div><h2 className="font-display text-lg font-semibold">Build defaults</h2><p className="text-sm text-muted-foreground">Used by the dashboard and every project workspace.</p></div>
      <div className="max-w-sm space-y-2"><label className="text-sm font-medium">Workflow</label><Select value={mode} onValueChange={(value) => setMode(value as typeof mode)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="build">Build immediately</SelectItem><SelectItem value="plan">Plan before building</SelectItem></SelectContent></Select></div>
      <div className="max-w-sm space-y-2"><label className="text-sm font-medium">Reasoning depth</label><Select value={reasoning} onValueChange={(value) => setReasoning(value as typeof reasoning)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="standard">Standard</SelectItem><SelectItem value="deep">Deep</SelectItem><SelectItem value="expert">Expert</SelectItem></SelectContent></Select><p className="text-xs text-muted-foreground">Deeper reasoning can take longer and use more model capacity.</p></div>
    </div>
  );
}

function SourceControlTab() {
  const [open, setOpen] = useState(false);
  const status = useGithubStatus(true);
  return <div className="space-y-5"><div><h2 className="font-display text-lg font-semibold">GitHub</h2><p className="text-sm text-muted-foreground">Import repositories and synchronize real project files.</p></div><div className="rounded-lg border border-border p-4 text-sm">{status.isLoading ? "Checking connection…" : status.data?.connected ? `Connected as ${status.data.username}` : "Not connected"}</div><Button onClick={() => setOpen(true)}><Github /> {status.data?.connected ? "Manage GitHub" : "Connect GitHub"}</Button><GithubDialog open={open} onOpenChange={setOpen} /></div>;
}

function PublishingTab() {
  return <div className="space-y-5"><div><h2 className="font-display text-lg font-semibold">Publishing</h2><p className="text-sm text-muted-foreground">Black Whole publishing and Vercel deployment live inside each project, where deployment status can be verified.</p></div><Button asChild><Link to="/dashboard"><Rocket /> Open a project</Link></Button></div>;
}

function NotificationsTab() {
  return <div className="space-y-5"><div><h2 className="font-display text-lg font-semibold">Notifications</h2><p className="text-sm text-muted-foreground">Build and publish emails will become available after the app’s sender domain is connected.</p></div><div className="rounded-lg border border-border p-4 text-sm text-muted-foreground">Email delivery is not configured yet. No non-working notification switches are shown.</div></div>;
}

function DataPrivacyTab() {
  return <div className="space-y-5"><div><h2 className="font-display text-lg font-semibold">Data & privacy</h2><p className="text-sm text-muted-foreground">Review how project content, analytics, and account data are handled.</p></div><Button asChild variant="outline"><Link to="/privacy">Privacy policy</Link></Button><p className="text-xs text-muted-foreground">Account export and deletion controls will appear after a verified export workflow is available.</p></div>;
}

function AppearanceTab() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-semibold">Appearance</h2>
        <p className="text-sm text-muted-foreground">Black Whole uses a bright, opaque engineering studio designed for long sessions.</p>
      </div>
      <div className="flex items-center gap-4 rounded-xl border border-primary/40 bg-card/40 p-4">
        <div className="h-16 w-24 rounded-md border border-border bg-background" />
        <div>
          <div className="flex items-center gap-2 font-medium">
            Studio Light <Check className="h-4 w-4 text-accent" />
          </div>
          <p className="text-sm text-muted-foreground">White surfaces with colour reserved for live activity and code.</p>
        </div>
      </div>
    </div>
  );
}
