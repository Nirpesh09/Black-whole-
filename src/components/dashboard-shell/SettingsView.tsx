import { Link, useNavigate } from "@tanstack/react-router";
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
  ArrowUpRight,
  Sparkles,
  Check,
  Gift,
  CalendarDays,
  Hammer,
  Coins,
  ArrowDownRight,
  Users,
  Copy,
  Share2,
  Bot,
  Github,
  Rocket,
  Search,
  Infinity as InfinityIcon,
  Settings as SettingsIcon,
  BarChart3,
  Code2,
  FolderCog,
  Wrench,
  Keyboard,
  Archive,
  LogOut,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { useAuth } from "@/hooks/use-auth";
import { useSubscription } from "@/hooks/useSubscription";
import { updateProfile, getLedger, getReferralInfo, getUsageStats } from "@/lib/user.functions";
import { SecurityTab } from "@/components/settings/SecurityTab";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ProviderModal } from "@/components/agent/ProviderModal";
import { Switch } from "@/components/ui/switch";
import { getByokPreference, setByokPreference } from "@/lib/provider-connections.functions";
import { GithubDialog, useGithubStatus } from "@/components/github/GithubDialog";
import { useBuildPreferences } from "@/hooks/use-build-preferences";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PLAN_BUILD_ALLOTMENTS } from "@/lib/plans";
import { listProjects } from "@/lib/projects.functions";
import { supabase } from "@/integrations/supabase/client";

/**
 * Settings rebuilt Freebuff-style: a flat 12-section left nav
 * (General, Account, Appearance, Usage, Billing, Earn, Model Providers,
 * Developer API, Project settings, Skills, Keyboard shortcuts, Archived)
 * in Black Whole black/white. Every section shows Black Whole's REAL
 * data/settings and only controls that actually work; sections with nothing
 * real behind them say so honestly instead of showing fake toggles.
 *
 * `mock` is for the temporary unauthenticated preview route only — it
 * overrides displayed values so the layout can be screenshotted without a
 * session. The real route never passes it.
 */
export type SettingsMock = {
  displayName?: string;
  email?: string;
  plan?: string;
  balance?: number;
  nextReset?: string;
  stepChargedThisMonth?: number;
  ultraBalance?: number;
  referralCode?: string;
  invitedCount?: number;
  referralBonus?: number;
  ledger?: { id: string; reason: string; delta: number; created_at: string }[];
  archived?: { id: string; name?: string | null; prompt?: string | null; updated_at?: string | null }[];
  githubConnected?: boolean;
  githubUsername?: string;
};

type SectionId =
  | "general"
  | "account"
  | "appearance"
  | "usage"
  | "billing"
  | "earn"
  | "providers"
  | "developer-api"
  | "project-settings"
  | "skills"
  | "shortcuts"
  | "archived";

const SECTIONS: { id: SectionId; label: string; icon: LucideIcon }[] = [
  { id: "general", label: "General", icon: SettingsIcon },
  { id: "account", label: "Account", icon: User },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "usage", label: "Usage", icon: BarChart3 },
  { id: "billing", label: "Billing", icon: CreditCard },
  { id: "earn", label: "Earn", icon: Gift },
  { id: "providers", label: "Model Providers", icon: KeyRound },
  { id: "developer-api", label: "Developer API", icon: Code2 },
  { id: "project-settings", label: "Project settings", icon: FolderCog },
  { id: "skills", label: "Skills", icon: Wrench },
  { id: "shortcuts", label: "Keyboard shortcuts", icon: Keyboard },
  { id: "archived", label: "Archived", icon: Archive },
];

export function SettingsView({ mock, initialSection }: { mock?: SettingsMock; initialSection?: SectionId }) {
  const [section, setSection] = useState<SectionId>(initialSection ?? "general");
  const [query, setQuery] = useState("");
  const { data: me } = useMe();
  const sub = useSubscription();

  const plan =
    mock?.plan ??
    (sub.isPro
      ? sub.subscription?.plan ?? "pro"
      : me?.profile?.plan === "pro" || me?.profile?.plan === "premium"
        ? me?.profile?.plan ?? "free"
        : "free");
  const balance = mock?.balance ?? me?.credits?.balance ?? 0;

  const visible = SECTIONS.filter((s) =>
    s.label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:flex-row">
      {/* Left nav — Freebuff's 12 sections, flat, searchable */}
      <aside className="shrink-0 md:w-64">
        <div className="mb-4 flex items-center justify-between px-2">
          <h1 className="text-2xl font-semibold text-white">Settings</h1>
          <Link
            to="/dashboard"
            className="flex items-center gap-1 text-sm text-zinc-500 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
        </div>
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search settings…"
            aria-label="Search settings"
            className="border-white/10 bg-white/[0.04] pl-9 text-white placeholder:text-zinc-600"
          />
        </div>
        <nav className="flex gap-1 overflow-x-auto md:flex-col">
          {visible.map((s) => (
            <button
              key={s.id}
              onClick={() => setSection(s.id)}
              className={cn(
                "flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm transition-colors",
                section === s.id
                  ? "bg-white/10 text-white"
                  : "text-zinc-500 hover:bg-white/[0.06] hover:text-white",
              )}
            >
              <s.icon className="h-4 w-4" /> {s.label}
            </button>
          ))}
          {visible.length === 0 && (
            <p className="px-3 py-2 text-sm text-zinc-500">No settings match “{query}”.</p>
          )}
        </nav>
        <Link
          to="/privacy"
          className="mt-4 block px-3 py-2 text-xs text-zinc-600 transition-colors hover:text-zinc-300"
        >
          Privacy policy
        </Link>
      </aside>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <motion.div
          key={section}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-white/[0.08] bg-[#141416] p-6"
        >
          {section === "general" && <GeneralSection />}
          {section === "account" && <AccountSection mock={mock} />}
          {section === "appearance" && <AppearanceTab />}
          {section === "usage" && <UsageSection mock={mock} plan={plan} />}
          {section === "billing" && <BillingTab plan={plan} balance={balance} mock={mock} />}
          {section === "earn" && <InviteTab mock={mock} />}
          {section === "providers" && <ProvidersTab />}
          {section === "developer-api" && <DeveloperApiSection />}
          {section === "project-settings" && <ProjectSettingsSection />}
          {section === "skills" && <SkillsSection />}
          {section === "shortcuts" && <ShortcutsSection />}
          {section === "archived" && <ArchivedSection mock={mock} />}
        </motion.div>
      </div>
    </div>
  );
}

/* ── General: the real build defaults (workflow + reasoning) ── */

function GeneralSection() {
  const { mode, setMode, reasoning, setReasoning } = useBuildPreferences();
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-white">General</h2>
        <p className="text-sm text-zinc-500">
          Defaults used by the dashboard and every project workspace. Saved on this device.
        </p>
      </div>
      <div className="max-w-sm space-y-2">
        <label className="text-sm font-medium text-white">Workflow</label>
        <Select value={mode} onValueChange={(value) => setMode(value as typeof mode)}>
          <SelectTrigger className="border-white/10 bg-black/40 text-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="build">Build immediately</SelectItem>
            <SelectItem value="plan">Plan before building</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="max-w-sm space-y-2">
        <label className="text-sm font-medium text-white">Reasoning depth</label>
        <Select value={reasoning} onValueChange={(value) => setReasoning(value as typeof reasoning)}>
          <SelectTrigger className="border-white/10 bg-black/40 text-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="standard">Standard</SelectItem>
            <SelectItem value="deep">Deep</SelectItem>
            <SelectItem value="expert">Expert</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-xs text-zinc-500">
          Deeper reasoning can take longer and use more model capacity.
        </p>
      </div>
      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
        <div className="flex items-center gap-2 text-sm font-medium text-white">
          <Bot className="h-4 w-4 text-zinc-400" /> Agent behaviour
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">
          The agent picks the model for each prompt automatically and never shows it to you.
          Runs keep going server-side until the work is done, even if you close the tab.
        </p>
      </div>
    </div>
  );
}

/* ── Account: real profile + GitHub connection + sign out ── */

function AccountSection({ mock }: { mock?: SettingsMock }) {
  const { data: me } = useMe();
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const update = useServerFn(updateProfile);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [ghOpen, setGhOpen] = useState(false);
  const ghStatus = useGithubStatus(true);

  const displayName = mock?.displayName ?? me?.profile?.display_name ?? "";
  const email = mock?.email ?? user?.email ?? "";
  const ghConnected = mock?.githubConnected ?? ghStatus.data?.connected ?? false;
  const ghUsername = mock?.githubUsername ?? ghStatus.data?.username;

  useEffect(() => {
    if (displayName) setName(displayName);
  }, [displayName]);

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

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await supabase.auth.signOut();
    } catch {
      /* ignore */
    }
    navigate({ to: "/auth" });
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-white">Account</h2>
        <p className="text-sm text-zinc-500">Manage your Black Whole profile.</p>
      </div>
      <div className="max-w-sm space-y-2">
        <label className="text-sm font-medium text-white">Display name</label>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="border-white/10 bg-black/40 text-white"
        />
      </div>
      <div className="max-w-sm space-y-2">
        <label className="text-sm font-medium text-white">Email</label>
        <Input readOnly value={email} className="border-white/10 bg-black/40 text-zinc-300" />
        <p className="text-xs text-zinc-500">
          Email is the address where updates about your account are sent. To change it, contact
          support.
        </p>
      </div>
      <button
        onClick={save}
        disabled={saving}
        className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50"
      >
        {saving ? "Saving…" : "Save changes"}
      </button>

      <div className="border-t border-white/[0.08] pt-5">
        <h3 className="text-sm font-medium text-white">Connections</h3>
        <div className="mt-3 flex max-w-md items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
          <div className="flex items-center gap-3">
            <Github className="h-5 w-5 text-zinc-300" />
            <div>
              <p className="text-sm font-medium text-white">GitHub</p>
              <p className="text-xs text-zinc-500">
                {ghStatus.isLoading && !mock
                  ? "Checking connection…"
                  : ghConnected
                    ? `Connected${ghUsername ? ` as ${ghUsername}` : ""}`
                    : "Not connected"}
              </p>
            </div>
          </div>
          <Button variant="outline" onClick={() => setGhOpen(true)}>
            {ghConnected ? "Manage" : "Connect"}
          </Button>
        </div>
        <GithubDialog open={ghOpen} onOpenChange={setGhOpen} />
      </div>

      <div className="border-t border-white/[0.08] pt-5">
        <h3 className="text-sm font-medium text-white">Security</h3>
        <p className="mt-1 text-sm text-zinc-500">
          Passkeys, sessions, and sign-in security live in the Security section of your account.
        </p>
        <div className="mt-3 max-w-md">
          <SecurityTab />
        </div>
      </div>

      <div className="border-t border-white/[0.08] pt-5">
        <button
          onClick={signOut}
          disabled={signingOut}
          className="flex items-center gap-2 rounded-lg border border-red-500/30 px-4 py-2 text-sm font-medium text-red-400 transition-colors hover:bg-red-500/10 disabled:opacity-50"
        >
          <LogOut className="h-4 w-4" />
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </div>
  );
}

/* ── Usage: real credit balance / plan / reset from getUsageStats ── */

function UsageSection({ mock, plan }: { mock?: SettingsMock; plan: string }) {
  const usageQ = useQuery({ queryKey: ["usage-stats"], queryFn: () => getUsageStats() });
  const data = usageQ.data;
  const balance = mock?.balance ?? data?.balance ?? 0;
  const allotment = PLAN_BUILD_ALLOTMENTS[plan] ?? PLAN_BUILD_ALLOTMENTS.free;
  const nextReset = mock?.nextReset ?? data?.nextReset;
  const nextResetLabel = nextReset
    ? new Date(nextReset).toLocaleDateString("en-US", { month: "long", day: "numeric" })
    : "—";
  const chargedThisMonth = mock?.stepChargedThisMonth ?? data?.stepChargedThisMonth ?? 0;
  const ultraBalance = mock?.ultraBalance ?? data?.ultraBalance ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-white">Usage</h2>
        <p className="text-sm text-zinc-500">
          Build credits power every run: a question or a small edit costs 1 credit, a new build
          costs 2, and a deep build costs 4. If a run fails, its credits come back automatically.
        </p>
      </div>
      {usageQ.isLoading && !mock ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-white/[0.04]" />
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Zap className="h-3.5 w-3.5 text-white" /> Build credits
              </div>
              <div className="mt-1 text-2xl font-semibold text-white">{balance}</div>
              <div className="text-[11px] text-zinc-500">available right now</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <CalendarDays className="h-3.5 w-3.5 text-white" /> Included monthly
              </div>
              <div className="mt-1 text-2xl font-semibold text-white">{allotment}</div>
              <div className="text-[11px] text-zinc-500">refreshes {nextResetLabel}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Hammer className="h-3.5 w-3.5 text-white" /> Used this month
              </div>
              <div className="mt-1 text-2xl font-semibold text-white">{chargedThisMonth}</div>
              <div className="text-[11px] text-zinc-500">credits on finished runs</div>
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 text-sm">
            <span className="font-medium text-white">Plan: {plan}</span>
            <span className="text-zinc-500">
              {" "}· {ultraBalance} Ultra run{ultraBalance === 1 ? "" : "s"} available
              {" "}· Runs on your own connected keys (Model Providers) never use credits.
            </span>
          </div>
          <Button asChild variant="outline">
            <Link to="/usage">
              Full usage breakdown <ArrowUpRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}

/* ── Billing: real plan, balance, ledger, upgrade links ── */

function BillingTab({
  plan,
  balance,
  mock,
}: {
  plan: string;
  balance: number;
  mock?: SettingsMock;
}) {
  const ledgerQ = useQuery({ queryKey: ["ledger"], queryFn: () => getLedger() });
  const ledger = mock?.ledger ?? ledgerQ.data ?? [];
  const earned = ledger.filter((l) => l.delta > 0).reduce((s, l) => s + l.delta, 0);
  const spent = ledger.filter((l) => l.delta < 0).reduce((s, l) => s + Math.abs(l.delta), 0);

  function entryMeta(reason: string, delta: number) {
    if (delta < 0) return { Icon: Hammer, tint: "text-red-400", bg: "bg-red-500/10" };
    if (reason.toLowerCase().includes("welcome"))
      return { Icon: Gift, tint: "text-white", bg: "bg-white/10" };
    if (reason.toLowerCase().includes("daily"))
      return { Icon: CalendarDays, tint: "text-white", bg: "bg-white/10" };
    return { Icon: Coins, tint: "text-white", bg: "bg-white/10" };
  }

  function fmtDate(iso: string) {
    const d = new Date(iso);
    return (
      d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
      " · " +
      d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-white">Plan &amp; billing</h2>
        <p className="text-sm text-zinc-500">
          {plan === "premium"
            ? "Your Premium plan includes 1,000 build credits every month. Questions and edits cost 1 credit, builds 2, deep builds 4 — failed runs are refunded automatically."
            : plan === "pro"
              ? "Your Pro plan includes 300 build credits every month. Questions and edits cost 1 credit, builds 2, deep builds 4 — failed runs are refunded automatically."
              : "The Free plan includes 25 build credits every month on Black Whole's own capacity — no API key needed. You can also build on your own provider key from the Model Providers section."}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-1.5 text-xs text-zinc-500">
            <Sparkles className="h-3.5 w-3.5 text-white" /> Build credits
          </div>
          <div className="mt-1 text-2xl font-semibold text-white">{balance}</div>
          <div className="text-[11px] text-zinc-500">available right now</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-1.5 text-xs text-zinc-500">
            <CalendarDays className="h-3.5 w-3.5 text-white" /> Included monthly
          </div>
          <div className="mt-1 text-2xl font-semibold text-white">
            {plan === "premium" ? "1,000" : plan === "pro" ? "300" : "25"}
          </div>
          <div className="text-[11px] text-zinc-500">tops up on the 1st</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-1.5 text-xs text-zinc-500">
            <InfinityIcon className="h-3.5 w-3.5 text-white" /> Top-ups
          </div>
          <div className="mt-1 text-2xl font-semibold text-white">∞</div>
          <div className="text-[11px] text-zinc-500">bought credits never expire</div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className={cn("rounded-xl border p-5", plan === "free" ? "border-white/25" : "border-white/10")}>
          <div className="text-lg font-semibold text-white">Free</div>
          <p className="mt-1 text-sm text-zinc-500">
            25 build credits/mo · 3 websites · Black Whole badge on sites
          </p>
          <button
            disabled={plan === "free"}
            onClick={() => {
              window.location.href = "/pricing";
            }}
            className="mt-4 w-full rounded-lg border border-white/10 bg-white/[0.03] py-2 text-sm font-medium text-zinc-400 disabled:opacity-50"
          >
            {plan === "free" ? "Current plan" : "Switch to Free"}
          </button>
        </div>
        <div className={cn("rounded-xl border p-5", plan === "pro" ? "border-white/25" : "border-white/10")}>
          <div className="flex items-center gap-2 text-lg font-semibold text-white">
            Pro <Sparkles className="h-4 w-4 text-white" />
          </div>
          <p className="mt-1 text-sm text-zinc-500">300 build credits/mo · Remove badge · Priority builds</p>
          <button
            disabled={plan === "pro" || plan === "premium"}
            onClick={() => {
              window.location.href = "/pricing";
            }}
            className="mt-4 w-full rounded-lg bg-white py-2 text-sm font-semibold text-black disabled:opacity-50"
          >
            {plan === "pro" ? "Current plan" : "Upgrade to Pro"}
          </button>
        </div>
        <div className={cn("rounded-xl border p-5", plan === "premium" ? "border-white/25 bg-white/[0.04]" : "border-white/10")}>
          <div className="flex items-center gap-2 text-lg font-semibold text-white">
            Premium <Sparkles className="h-4 w-4 text-white" />
          </div>
          <p className="mt-1 text-sm text-zinc-500">Everything in Pro · 1,000 build credits/mo · Top up any time</p>
          <button
            disabled={plan === "premium"}
            onClick={() => {
              window.location.href = "/pricing";
            }}
            className="mt-4 w-full rounded-lg bg-white py-2 text-sm font-semibold text-black disabled:opacity-50"
          >
            {plan === "premium" ? "Current plan" : "Upgrade to Premium"}
          </button>
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-medium text-white">Activity</h3>
          <div className="flex items-center gap-3 text-xs text-zinc-500">
            <span className="flex items-center gap-1 text-white">
              <ArrowUpRight className="h-3.5 w-3.5" /> {earned} earned
            </span>
            <span className="flex items-center gap-1 text-red-400">
              <ArrowDownRight className="h-3.5 w-3.5" /> {spent} spent
            </span>
          </div>
        </div>
        <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08]">
          {ledger.length ? (
            ledger.map((l) => {
              const { Icon, tint, bg } = entryMeta(l.reason, l.delta);
              return (
                <div key={l.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", bg, tint)}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-white">{l.reason}</div>
                    <div className="text-xs text-zinc-500">{fmtDate(l.created_at)}</div>
                  </div>
                  <span className={cn("font-mono font-medium", l.delta > 0 ? "text-white" : "text-red-400")}>
                    {l.delta > 0 ? "+" : ""}
                    {l.delta}
                  </span>
                </div>
              );
            })
          ) : (
            <div className="px-4 py-3 text-sm text-zinc-500">No activity yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Earn: real referral info ── */

function InviteTab({ mock }: { mock?: SettingsMock }) {
  const infoQ = useQuery({ queryKey: ["referral"], queryFn: () => getReferralInfo() });
  const [copied, setCopied] = useState(false);
  const info = infoQ.data;
  const code = mock?.referralCode ?? info?.code ?? null;
  const invitedCount = mock?.invitedCount ?? info?.invitedCount ?? 0;
  const bonus = mock?.referralBonus ?? info?.bonus ?? 1;

  const link =
    code && typeof window !== "undefined" ? `${window.location.origin}/auth?ref=${code}` : "";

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
          text: `Join me on Black Whole and we both get ${bonus} free Ultra run${bonus > 1 ? "s" : ""}!`,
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
        <h2 className="text-lg font-semibold text-white">Earn</h2>
        <p className="text-sm text-zinc-500">
          Share your link. When a friend signs up, you{" "}
          <span className="font-medium text-white">
            both get {bonus} free Ultra run{bonus > 1 ? "s" : ""}
          </span>{" "}
          for frontier models.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-1.5 text-xs text-zinc-500">
            <Users className="h-3.5 w-3.5 text-white" /> Friends invited
          </div>
          <div className="mt-1 text-2xl font-semibold text-white">{invitedCount}</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-1.5 text-xs text-zinc-500">
            <Gift className="h-3.5 w-3.5 text-white" /> Credits earned
          </div>
          <div className="mt-1 text-2xl font-semibold text-white">{invitedCount * bonus}</div>
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium text-white">Your referral link</label>
        <div className="flex gap-2">
          <Input readOnly value={link} className="border-white/10 bg-black/40 font-mono text-xs text-zinc-300" />
          <button
            onClick={copy}
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-sm font-medium text-white hover:bg-white/[0.08]"
          >
            {copied ? <Check className="h-4 w-4 text-white" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="text-xs text-zinc-500">
          Your code: <span className="font-mono text-white">{code ?? "…"}</span>
        </p>
      </div>

      <button
        onClick={share}
        className="flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black transition-opacity hover:opacity-90"
      >
        <Share2 className="h-4 w-4" /> Share invite
      </button>
    </div>
  );
}

/* ── Model Providers: real provider connections + BYOK switch ── */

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
        <h2 className="text-lg font-semibold text-white">Model Providers</h2>
        <p className="text-sm text-zinc-500">
          Connect and verify your own provider. Keys are encrypted before storage and never
          returned to your browser.
        </p>
      </div>
      <Button onClick={() => setOpen(true)}>
        <KeyRound /> Manage provider connections
      </Button>
      <ProviderModal open={open} onClose={() => setOpen(false)} />
      <div className="rounded-lg border border-white/[0.08] p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Advanced — use my own keys for builds
            </h3>
            <p className="mt-1 text-sm text-zinc-500">
              Off (default): Black Whole&rsquo;s built-in capacity builds for you, and runs use
              your build credits. On: builds run on the provider keys you have connected instead,
              and do not use build credits — your provider bills that usage to you.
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

/* ── Developer API: honest empty state (no key-issuing exists yet) ── */

function DeveloperApiSection() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-white">Developer API</h2>
        <p className="text-sm text-zinc-500">
          Programmatic access to Black Whole from your own code.
        </p>
      </div>
      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-5">
        <div className="flex items-center gap-2 text-sm font-medium text-white">
          <Code2 className="h-4 w-4 text-zinc-400" /> No API keys yet
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">
          Black Whole doesn&apos;t issue developer API keys yet, so there&apos;s nothing to create
          or revoke here. Your provider keys for builds live under Model Providers, and the
          docs explain how secrets work in projects.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to="/docs/secrets">
              How secrets work <ArrowUpRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/docs/api-keys">
              API keys docs <ArrowUpRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ── Project settings: honest empty state (per-project, lives in workspace) ── */

function ProjectSettingsSection() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-white">Project settings</h2>
        <p className="text-sm text-zinc-500">
          Settings that belong to one project — its name, domain, and publishing — live inside
          that project&apos;s workspace, not here.
        </p>
      </div>
      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-5">
        <div className="flex items-center gap-2 text-sm font-medium text-white">
          <FolderCog className="h-4 w-4 text-zinc-400" /> Pick a project to configure it
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">
          Open any site from Sites, then use its workspace settings. There are no account-wide
          project defaults to show here.
        </p>
        <div className="mt-4">
          <Button asChild>
            <Link to="/projects">
              <Rocket className="h-4 w-4" /> Open Sites
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ── Skills: real packs listed; toggles live in Agent → Integrations ── */

const SKILL_INFO = [
  { name: "Backend Functions", desc: "Create and run scheduled automations & background tasks." },
  { name: "Web Research", desc: "Live web search grounded in real results (Tavily)." },
  { name: "Code Generation", desc: "Generate & preview complete websites instantly." },
  { name: "Data Analysis", desc: "Inspect and answer questions about your project data." },
];

function SkillsSection() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-white">Skills</h2>
        <p className="text-sm text-zinc-500">
          Capability packs the agent can use. They are switched on and off per agent, in the
          Agent&apos;s Integrations page — not here, so this page never shows a toggle that
          doesn&apos;t do anything.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {SKILL_INFO.map((s) => (
          <div key={s.name} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Wrench className="h-4 w-4 text-zinc-400" /> {s.name}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">{s.desc}</p>
          </div>
        ))}
      </div>
      <Button asChild>
        <Link to="/agent/connectors">
          <Sparkles className="h-4 w-4" /> Manage capability packs
        </Link>
      </Button>
    </div>
  );
}

/* ── Keyboard shortcuts: only shortcuts that really exist ── */

const REAL_SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "Ctrl / ⌘ + K", action: "Search chats, projects, and commands" },
  { keys: "Ctrl / ⌘ + B", action: "Toggle the sidebar (dashboard)" },
  { keys: "Esc", action: "Close dialogs and menus" },
];

function ShortcutsSection() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-white">Keyboard shortcuts</h2>
        <p className="text-sm text-zinc-500">
          Shortcuts that work across Black Whole. Only shortcuts that are actually wired up
          are listed — the rest aren&apos;t shown rather than listed as if they worked.
        </p>
      </div>
      <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08]">
        {REAL_SHORTCUTS.map((s) => (
          <div key={s.keys} className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="text-sm text-zinc-300">{s.action}</span>
            <kbd className="shrink-0 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-xs text-white">
              {s.keys}
            </kbd>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Archived: real archived projects (status = archived), or honest empty ── */

function ArchivedSection({ mock }: { mock?: SettingsMock }) {
  const listFn = useServerFn(listProjects);
  const { data, isLoading } = useQuery({
    queryKey: ["projects-page"],
    queryFn: () => listFn(),
  });
  const archived: NonNullable<SettingsMock["archived"]> =
    mock?.archived ??
    (
      ((data ?? []) as {
        id: string;
        name?: string | null;
        prompt?: string | null;
        updated_at?: string | null;
        status?: string | null;
      }[])
        .filter((p) => p.status === "archived")
        .map(({ id, name, prompt, updated_at }) => ({ id, name, prompt, updated_at }))
    );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-white">Archived</h2>
        <p className="text-sm text-zinc-500">
          Projects you archived. Open one to view it.
        </p>
      </div>
      {isLoading && !mock ? (
        <p className="text-sm text-zinc-500">Loading…</p>
      ) : archived.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            <Archive className="h-4 w-4 text-zinc-400" /> No archived projects
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">
            Archived projects stay here. Open one to view it.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08]">
          {archived.map((p) => (
            <Link
              key={p.id}
              to="/workspace/$projectId"
              params={{ projectId: p.id }}
              className="block px-4 py-3 transition-colors hover:bg-white/[0.04]"
            >
              <span className="block truncate text-sm font-medium text-white">
                {p.name && p.name !== "New Project" ? p.name : (p.prompt ?? "Untitled project")}
              </span>
              <span className="mt-0.5 block text-xs text-zinc-500">
                {p.updated_at ? new Date(p.updated_at).toLocaleDateString() : ""}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Appearance: real loading-screen theme choice ── */

function AppearanceTab() {
  const [theme, setTheme] = useState<"black" | "white">(() => {
    try {
      return window.localStorage.getItem("bw.theme") === "white" ? "white" : "black";
    } catch {
      return "black";
    }
  });

  function choose(next: "black" | "white") {
    setTheme(next);
    try {
      window.localStorage.setItem("bw.theme", next);
    } catch {
      /* private mode — the choice just doesn't persist */
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-white">Appearance</h2>
        <p className="text-sm text-zinc-500">
          Black Whole is black and white by design. The one choice that changes how the app
          looks is the loading screen.
        </p>
      </div>
      <div>
        <h3 className="text-sm font-medium text-white">Loading screen</h3>
        <p className="mt-1 text-sm text-zinc-500">
          The loading screen that shows while pages open follows this choice.
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          {(["black", "white"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => choose(t)}
              aria-pressed={theme === t}
              className={cn(
                "flex items-center gap-3 rounded-xl border p-4 text-sm font-medium capitalize transition-colors",
                theme === t
                  ? "border-white/60 bg-white/[0.06] text-white"
                  : "border-white/10 text-zinc-400 hover:border-white/30",
              )}
            >
              <span
                className={cn(
                  "h-10 w-14 rounded-md border",
                  t === "black" ? "border-white/20 bg-black" : "border-black/20 bg-white",
                )}
              />
              {t}
              {theme === t && <Check className="h-4 w-4 text-white" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
