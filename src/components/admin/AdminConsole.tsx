import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { sendBroadcast, listBroadcasts } from "@/lib/rewards.functions";
import { countEmailRecipients, sendEmailBlast } from "@/lib/admin.functions";
import { getAdminSplash, uploadSplashImage, saveSplash } from "@/lib/splash.functions";
import { sendUpdateEmail, updateEmailAudienceCounts } from "@/lib/update-email.functions";
import { emailHtml, type Audience, type Tier } from "@/lib/update-email-template";
import {
  amIAdmin,
  listUsers,
  suspendUser,
  banUser,
  setUserStatus,
  resetUserPassword,
  adjustCredits,
  setUserPlan,
  listActivity,
  listAudit,
  listFraudFlags,
  reviewFraudFlag,
  runFraudScan,
  type AdminUserRow,
} from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { HealthTab, UserDetailTab } from "./AdminHealth";
import { OwnerTab } from "./AdminOwner";
import { AdminBackdrop } from "./AdminBackdrop";
import { listVisitors } from "@/lib/watcher.functions";

// Rendered only behind the isolated admin gate at /secure-admin-access.


const TABS = [
  "Overview",
  "Health",
  "Users",
  "Peoples",
  "User detail",
  "AI Detection",
  "Activity",
  "Audit",
  "Broadcast",
  "Splash",
  "Owner",
] as const;
type Tab = (typeof TABS)[number];


export function AdminPage() {
  const checkAdmin = useServerFn(amIAdmin);
  const { data: gate, isLoading } = useQuery({ queryKey: ["amIAdmin"], queryFn: () => checkAdmin() });
  const [tab, setTab] = useState<Tab>("Overview");

  if (isLoading) return <Centered>Checking access…</Centered>;
  if (!gate?.isAdmin)
    return (
      <Centered>
        <div className="text-center">
          <p className="text-lg font-semibold" style={{ color: "#1A1A1A" }}>
            403 — Admins only
          </p>
          <p className="mt-1 text-sm" style={{ color: "#6B6B6B" }}>
            You don't have access to the admin panel.
          </p>
          <Link to="/agent" className="mt-4 inline-block text-sm font-medium text-[#6366F1] underline">
            Back to Black Whole
          </Link>
        </div>
      </Centered>
    );

  const NAV: { group: string; items: Tab[] }[] = [
    { group: "Main", items: ["Overview", "Users", "Peoples"] },
    { group: "Safety", items: ["Health", "AI Detection", "Activity", "Audit"] },
    { group: "Manage", items: ["User detail", "Broadcast", "Splash", "Owner"] },
  ];

  return (
    <div className="relative min-h-screen" style={{ background: "#070709" }}>
      <AdminBackdrop />
      <div className="relative z-10 flex min-h-screen flex-col md:flex-row">
        <aside className="shrink-0 border-b border-white/10 bg-black/40 backdrop-blur md:sticky md:top-0 md:h-screen md:w-60 md:border-b-0 md:border-r md:border-white/10">
          <div className="flex items-center gap-3 px-5 pb-1 pt-5">
            <span className="h-9 w-9 shrink-0 animate-pulse rounded-full border-[3px] border-white" aria-hidden />
            <div>
              <p className="text-sm font-bold leading-tight text-white">Admin Control Center</p>
              <p className="text-[11px] leading-tight text-white/50">Black Whole · live data</p>
            </div>
          </div>
          <nav className="flex gap-4 overflow-x-auto px-3 pb-4 md:block md:space-y-4">
            {NAV.map((g) => (
              <div key={g.group} className="shrink-0 md:shrink">
                <p className="hidden px-2 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-widest text-white/35 md:block">
                  {g.group}
                </p>
                <div className="flex gap-1 md:block md:space-y-1">
                  {g.items.map((t) => (
                    <button
                      key={t}
                      onClick={() => setTab(t)}
                      className="whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition hover:bg-white/10 md:block md:w-full"
                      style={
                        tab === t
                          ? { background: "#6366F1", color: "#fff" }
                          : { color: "rgba(255,255,255,0.65)" }
                      }
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </nav>
          <div className="hidden px-5 pb-5 md:block">
            <Link to="/agent" className="text-sm font-medium text-white/60 transition hover:text-white">
              ← Back to Black Whole
            </Link>
          </div>
        </aside>

        <main className="min-w-0 flex-1 p-3 sm:p-5">
          <div className="rounded-2xl p-4 shadow-2xl sm:p-5" style={{ background: "rgba(250,250,248,0.98)" }}>
            {tab === "Overview" && <OverviewTab />}
            {tab === "Health" && <HealthTab />}
            {tab === "User detail" && <UserDetailTab />}
            {tab === "Owner" && <OwnerTab />}
            {tab === "Users" && <UsersTab />}
            {tab === "Peoples" && <PeoplesTab />}
            {tab === "AI Detection" && <FraudTab />}
            {tab === "Activity" && <ActivityTab />}
            {tab === "Audit" && <AuditTab />}
            {tab === "Broadcast" && <BroadcastTab />}
            {tab === "Splash" && <SplashTab />}
          </div>
        </main>
      </div>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center" style={{ background: "#FAFAF8" }}>
      {children}
    </div>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border bg-white p-4 ${className}`} style={{ borderColor: "#E5E5E0" }}>
      {children}
    </div>
  );
}

/** Distinguishes a real load failure from a genuinely empty result — an empty
 *  state and a broken query looked identical before this, so a failed load
 *  silently read as "no data at all". */
function ErrorBanner({ error }: { error: unknown }) {
  return (
    <p className="rounded-lg p-3 text-sm" style={{ background: "#FEE2E2", color: "#991B1B" }}>
      Couldn't load this: {error instanceof Error ? error.message : "unknown error"}
    </p>
  );
}

function OverviewTab() {
  const fn = useServerFn(listUsers);
  const { data: users, isError, error } = useQuery({
    queryKey: ["adminUsers", ""],
    queryFn: () => fn({ data: {} }),
    refetchInterval: 30000,
  });
  if (isError) return <ErrorBanner error={error} />;
  const rows = users ?? [];
  const stats = [
    { label: "Total users", value: rows.length },
    { label: "Suspended", value: rows.filter((u) => u.status === "suspended").length },
    { label: "Banned", value: rows.filter((u) => u.status === "banned").length },
    { label: "Flagged", value: rows.filter((u) => u.flagged).length },
    { label: "Credits held", value: rows.reduce((s, u) => s + u.credits, 0) },
    { label: "Pro plans", value: rows.filter((u) => u.plan === "pro").length },
  ];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.label}>
            <p className="text-xs" style={{ color: "#6B6B6B" }}>
              {s.label}
            </p>
            <p className="mt-1 text-3xl font-bold" style={{ color: "#1A1A1A" }}>
              {s.value}
            </p>
          </Card>
        ))}
      </div>
      <SignupGraph rows={rows} />
    </div>
  );
}

/** Bar graph of new signups per day over the last 14 days, from auth rows. */
function SignupGraph({ rows }: { rows: AdminUserRow[] }) {
  const days: { label: string; count: number }[] = [];
  const now = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push({
      label: `${d.getDate()}/${d.getMonth() + 1}`,
      count: rows.filter((u) => (u.created_at ?? "").slice(0, 10) === key).length,
    });
  }
  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((sum, d) => sum + d.count, 0);
  return (
    <Card>
      <div className="mb-3 flex items-baseline justify-between">
        <p className="text-sm font-semibold" style={{ color: "#1A1A1A" }}>
          New signups — last 14 days
        </p>
        <p className="text-xs" style={{ color: "#6B6B6B" }}>
          {total} new
        </p>
      </div>
      <div className="flex h-28 items-end gap-1.5">
        {days.map((d) => (
          <div key={d.label} className="flex flex-1 flex-col items-center gap-1" title={`${d.label}: ${d.count} signups`}>
            <span className="text-[10px]" style={{ color: "#6B6B6B" }}>
              {d.count || ""}
            </span>
            <div
              className="w-full rounded-t"
              style={{ height: `${Math.max(4, (d.count / max) * 72)}px`, background: d.count ? "#6366F1" : "#E7E7E2" }}
            />
            <span className="text-[9px]" style={{ color: "#9A9A92" }}>
              {d.label}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function UsersTab() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const fn = useServerFn(listUsers);
  const { data: users, isFetching, isError, error } = useQuery({
    queryKey: ["adminUsers", search],
    queryFn: () => fn({ data: { search: search || undefined } }),
  });
  const [target, setTarget] = useState<AdminUserRow | null>(null);
  const [mode, setMode] = useState<"suspend" | "credits" | null>(null);

  const refresh = () => qc.invalidateQueries({ queryKey: ["adminUsers"] });

  const banFn = useServerFn(banUser);
  const reinstateFn = useServerFn(setUserStatus);
  const resetFn = useServerFn(resetUserPassword);

  const ban = useMutation({
    mutationFn: (v: { id: string; alsoIpBan?: boolean }) => banFn({ data: { userId: v.id, reason: "Banned by admin", alsoIpBan: !!v.alsoIpBan } }),
    onSuccess: (r) => {
      toast.success("User banned everywhere & projects archived");
      const em = (r as { email?: { sent: boolean; error?: string } } | undefined)?.email;
      if (em && !em.sent) toast.warning(`Ban email NOT sent (${em.error ?? "unknown"}) — ban still stands`);
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const reinstate = useMutation({
    mutationFn: (id: string) => reinstateFn({ data: { userId: id, status: "active" } }),
    onSuccess: () => {
      toast.success("User reinstated");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const planFn = useServerFn(setUserPlan);
  const changePlan = useMutation({
    mutationFn: (v: { userId: string; plan: "free" | "pro" }) => planFn({ data: v }),
    onSuccess: (r) => {
      toast.success(`Plan set to ${r.plan}`);
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const reset = useMutation({
    mutationFn: (id: string) => resetFn({ data: { userId: id } }),
    onSuccess: () => toast.success("Password reset link generated"),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-3">
      <UsersAnalytics rows={users ?? []} />
      <Card>
      <div className="mb-3 flex items-center gap-2">
        <Input
          placeholder="Search email or name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        {isFetching && <span className="text-xs" style={{ color: "#6B6B6B" }}>Loading…</span>}
      </div>
      {isError && <div className="mb-3"><ErrorBanner error={error} /></div>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left" style={{ borderColor: "#E5E5E0", color: "#6B6B6B" }}>
              <th className="py-2 pr-3 font-medium">User</th>
              <th className="py-2 pr-3 font-medium">Plan</th>
              <th className="py-2 pr-3 font-medium">Credits</th>
              <th className="py-2 pr-3 font-medium">Status</th>
              <th className="py-2 pr-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {(users ?? []).map((u) => (
              <tr key={u.id} className="border-b" style={{ borderColor: "#F0F0EC" }}>
                <td className="py-2 pr-3">
                  <div className="font-medium" style={{ color: "#1A1A1A" }}>
                    {u.display_name || "—"} {u.flagged && <span title="Flagged">🚩</span>}
                  </div>
                  <div className="text-xs" style={{ color: "#6B6B6B" }}>
                    {u.email}
                  </div>
                </td>
                <td className="py-2 pr-3">{u.plan ?? "free"}</td>
                <td className="py-2 pr-3">{u.credits}</td>
                <td className="py-2 pr-3">
                  <StatusBadge status={u.status} />
                </td>
                <td className="py-2 pr-3">
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="outline" onClick={() => { setTarget(u); setMode("credits"); }}>
                      Credits
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={changePlan.isPending}
                      onClick={() =>
                        changePlan.mutate({
                          userId: u.id,
                          plan: (u.plan ?? "free") === "pro" ? "free" : "pro",
                        })
                      }
                    >
                      {(u.plan ?? "free") === "pro" ? "Downgrade" : "Make Pro"}
                    </Button>
                    {u.status === "active" ? (
                      <Button size="sm" variant="outline" onClick={() => { setTarget(u); setMode("suspend"); }}>
                        Suspend
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => reinstate.mutate(u.id)}>
                        Reinstate
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => reset.mutate(u.id)}>
                      Reset pwd
                    </Button>
                    {u.status !== "banned" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-red-600"
                        onClick={() => {
                          if (confirm(`Ban ${u.email}? Blocks sign-in, agent and re-signup; archives projects.`)) ban.mutate({ id: u.id });
                        }}
                      >
                        Ban
                      </Button>
                    )}
                    {u.status !== "banned" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-red-700"
                        onClick={() => {
                          if (confirm(`Ban ${u.email} AND their IP? No new account from their IP can sign up or sign in.`))
                            ban.mutate({ id: u.id, alsoIpBan: true });
                        }}
                      >
                        Ban + IP
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {users && users.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center" style={{ color: "#6B6B6B" }}>
                  No users found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {target && mode === "suspend" && (
        <SuspendDialog user={target} onClose={() => { setTarget(null); setMode(null); }} onDone={refresh} />
      )}
      {target && mode === "credits" && (
        <CreditsDialog user={target} onClose={() => { setTarget(null); setMode(null); }} onDone={refresh} />
      )}
      </Card>
    </div>
  );
}

/** Live analytics strip for the Users section: totals, new signups, the
 *  14-day graph, and users-by-country (country comes from each account's
 *  most recent visitor session, joined client-side). */
function UsersAnalytics({ rows }: { rows: AdminUserRow[] }) {
  const visitorsFn = useServerFn(listVisitors);
  const { data: vData } = useQuery({
    queryKey: ["adminVisitorsForUsers"],
    queryFn: () => visitorsFn({ data: { limit: 200, offset: 0 } }),
    refetchInterval: 30000,
  });
  const nowMs = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const stats = [
    { label: "Total users", value: rows.length },
    { label: "New today", value: rows.filter((u) => (u.created_at ?? "").slice(0, 10) === today).length },
    {
      label: "New this week",
      value: rows.filter((u) => u.created_at && nowMs - new Date(u.created_at).getTime() < 7 * 864e5).length,
    },
    { label: "Pro plans", value: rows.filter((u) => u.plan === "pro").length },
    { label: "Suspended", value: rows.filter((u) => u.status === "suspended").length },
    { label: "Banned", value: rows.filter((u) => u.status === "banned").length },
  ];
  const countryByUser = new Map<string, string>();
  for (const v of (vData?.visitors ?? []) as unknown as { user_id?: string | null; country?: string | null }[]) {
    if (v.user_id && v.country && !countryByUser.has(v.user_id)) countryByUser.set(v.user_id, v.country);
  }
  const byCountry = new Map<string, number>();
  for (const u of rows) {
    const c = countryByUser.get(u.id);
    if (c) byCountry.set(c, (byCountry.get(c) ?? 0) + 1);
  }
  const countries = [...byCountry.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const maxC = Math.max(1, ...countries.map(([, n]) => n));
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {stats.map((s) => (
          <Card key={s.label}>
            <p className="text-xs" style={{ color: "#6B6B6B" }}>
              {s.label}
            </p>
            <p className="mt-1 text-3xl font-bold" style={{ color: "#1A1A1A" }}>
              {s.value}
            </p>
          </Card>
        ))}
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <SignupGraph rows={rows} />
        </div>
        <Card className="lg:col-span-2">
          <p className="mb-3 text-sm font-semibold" style={{ color: "#1A1A1A" }}>
            Users by country
          </p>
          {countries.length === 0 && (
            <p className="text-sm" style={{ color: "#6B6B6B" }}>
              No location data yet — countries appear here as users visit the site.
            </p>
          )}
          <div className="space-y-2">
            {countries.map(([c, n]) => (
              <div key={c}>
                <div className="mb-0.5 flex justify-between text-xs">
                  <span style={{ color: "#1A1A1A" }}>{c}</span>
                  <span style={{ color: "#6B6B6B" }}>{n}</span>
                </div>
                <div className="h-2 rounded-full" style={{ background: "#EFEFEA" }}>
                  <div className="h-2 rounded-full" style={{ width: `${(n / maxC) * 100}%`, background: "#6366F1" }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

type VisitorRow = {
  id: string;
  ip: string;
  country: string | null;
  city: string | null;
  browser: string | null;
  os: string | null;
  device: string | null;
  first_seen: string;
  last_seen: string;
  page_views: number;
  risk_score: number;
  signedIn: boolean;
  banned: boolean;
};

function timeAgo(iso: string) {
  const sec = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (sec < 60) return "just now";
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

/** Peoples: every tracked visitor (signed-in and anonymous) from
 *  visitor_sessions, refreshed every 15 seconds. */
function PeoplesTab() {
  const fn = useServerFn(listVisitors);
  const { data, isError, error, isFetching } = useQuery({
    queryKey: ["adminPeoples"],
    queryFn: () => fn({ data: { limit: 100, offset: 0 } }),
    refetchInterval: 15000,
  });
  if (isError) return <ErrorBanner error={error} />;
  const visitors = (data?.visitors ?? []) as unknown as VisitorRow[];
  const online = visitors.filter((v) => Date.now() - new Date(v.last_seen).getTime() < 5 * 60 * 1000).length;
  const signedIn = visitors.filter((v) => v.signedIn).length;
  const byCountry = new Map<string, number>();
  for (const v of visitors) if (v.country) byCountry.set(v.country, (byCountry.get(v.country) ?? 0) + 1);
  const countries = [...byCountry.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const maxC = Math.max(1, ...countries.map(([, n]) => n));
  const stats = [
    { label: "People tracked", value: data?.total ?? visitors.length },
    { label: "Online now", value: online },
    { label: "Signed in", value: signedIn },
    { label: "Anonymous", value: visitors.length - signedIn },
    { label: "Countries", value: byCountry.size },
    { label: "Banned", value: visitors.filter((v) => v.banned).length },
  ];
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
        </span>
        <p className="text-sm font-semibold" style={{ color: "#1A1A1A" }}>
          Live people on Black Whole{isFetching ? " · updating…" : ""}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {stats.map((s) => (
          <Card key={s.label}>
            <p className="text-xs" style={{ color: "#6B6B6B" }}>
              {s.label}
            </p>
            <p className="mt-1 text-3xl font-bold" style={{ color: "#1A1A1A" }}>
              {s.value}
            </p>
          </Card>
        ))}
      </div>
      <Card>
        <p className="mb-3 text-sm font-semibold" style={{ color: "#1A1A1A" }}>
          Top countries
        </p>
        {countries.length === 0 && (
          <p className="text-sm" style={{ color: "#6B6B6B" }}>
            No visitors tracked yet — people appear here the moment they open the site.
          </p>
        )}
        <div className="grid gap-x-8 gap-y-2 md:grid-cols-2">
          {countries.map(([c, n]) => (
            <div key={c}>
              <div className="mb-0.5 flex justify-between text-xs">
                <span style={{ color: "#1A1A1A" }}>{c}</span>
                <span style={{ color: "#6B6B6B" }}>{n}</span>
              </div>
              <div className="h-2 rounded-full" style={{ background: "#EFEFEA" }}>
                <div className="h-2 rounded-full" style={{ width: `${(n / maxC) * 100}%`, background: "#6366F1" }} />
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: "#E5E5E0", color: "#6B6B6B" }}>
                <th className="py-2 pr-3 font-medium">Person</th>
                <th className="py-2 pr-3 font-medium">Location</th>
                <th className="py-2 pr-3 font-medium">Device</th>
                <th className="py-2 pr-3 font-medium">Pages</th>
                <th className="py-2 pr-3 font-medium">First seen</th>
                <th className="py-2 pr-3 font-medium">Last seen</th>
                <th className="py-2 font-medium">Risk</th>
              </tr>
            </thead>
            <tbody>
              {visitors.map((v) => (
                <tr key={v.id} className="border-b" style={{ borderColor: "#F0F0EC" }}>
                  <td className="py-2 pr-3">
                    <div className="font-medium" style={{ color: "#1A1A1A" }}>
                      {v.ip}
                    </div>
                    <div className="text-xs" style={{ color: "#6B6B6B" }}>
                      {v.signedIn ? "Signed in" : "Anonymous"}
                      {v.banned ? " · BANNED" : ""}
                    </div>
                  </td>
                  <td className="py-2 pr-3" style={{ color: "#1A1A1A" }}>
                    {v.country ?? "—"}
                    {v.city ? <span style={{ color: "#6B6B6B" }}>, {v.city}</span> : null}
                  </td>
                  <td className="py-2 pr-3" style={{ color: "#1A1A1A" }}>
                    {[v.device, v.os, v.browser].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td className="py-2 pr-3" style={{ color: "#1A1A1A" }}>
                    {v.page_views}
                  </td>
                  <td className="py-2 pr-3" style={{ color: "#6B6B6B" }}>
                    {timeAgo(v.first_seen)}
                  </td>
                  <td className="py-2 pr-3" style={{ color: "#6B6B6B" }}>
                    {timeAgo(v.last_seen)}
                  </td>
                  <td className="py-2">
                    <span
                      className="rounded-full px-2 py-0.5 text-xs font-medium"
                      style={
                        v.risk_score >= 50
                          ? { background: "#FEE2E2", color: "#991B1B" }
                          : v.risk_score >= 25
                            ? { background: "#FEF3C7", color: "#92400E" }
                            : { background: "#F1F1EC", color: "#6B6B6B" }
                      }
                    >
                      {v.risk_score}
                    </span>
                  </td>
                </tr>
              ))}
              {visitors.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center" style={{ color: "#6B6B6B" }}>
                    No people tracked yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function StatusBadge({ status }: { status: AdminUserRow["status"] }) {
  const map = {
    active: { bg: "#DCFCE7", fg: "#166534" },
    suspended: { bg: "#FEF3C7", fg: "#92400E" },
    banned: { bg: "#FEE2E2", fg: "#991B1B" },
  }[status];
  return (
    <span className="rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: map.bg, color: map.fg }}>
      {status}
    </span>
  );
}

function SuspendDialog({ user, onClose, onDone }: { user: AdminUserRow; onClose: () => void; onDone: () => void }) {
  const [days, setDays] = useState(7);
  const [reason, setReason] = useState("");
  const [auto, setAuto] = useState(true);
  const [notify, setNotify] = useState(false);
  const fn = useServerFn(suspendUser);
  const m = useMutation({
    mutationFn: () =>
      fn({
        data: {
          userId: user.id,
          until: new Date(Date.now() + days * 86_400_000).toISOString(),
          reason: reason || "Policy violation",
          autoUnsuspend: auto,
          notify,
        },
      }),
    onSuccess: () => {
      toast.success("User suspended");
      onDone();
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Suspend {user.email}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Duration (days)</Label>
            <Input type="number" min={1} value={days} onChange={(e) => setDays(Number(e.target.value))} />
          </div>
          <div>
            <Label>Reason</Label>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason shown to the user" />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="auto">Auto-unsuspend when time elapses</Label>
            <Switch id="auto" checked={auto} onCheckedChange={setAuto} />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="notify">Email the user</Label>
            <Switch id="notify" checked={notify} onCheckedChange={setNotify} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => m.mutate()} disabled={m.isPending}>
            {m.isPending ? "Suspending…" : "Suspend"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreditsDialog({ user, onClose, onDone }: { user: AdminUserRow; onClose: () => void; onDone: () => void }) {
  const [delta, setDelta] = useState(0);
  const [reason, setReason] = useState("");
  const fn = useServerFn(adjustCredits);
  const m = useMutation({
    mutationFn: () => fn({ data: { userId: user.id, delta, reason: reason || "Manual adjustment" } }),
    onSuccess: (r) => {
      toast.success(`New balance: ${r.balance}`);
      onDone();
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adjust credits — {user.email}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm" style={{ color: "#6B6B6B" }}>
            Current balance: <strong>{user.credits}</strong>. Use a negative number to remove credits.
          </p>
          <Input type="number" value={delta} onChange={(e) => setDelta(Number(e.target.value))} />
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (logged)" />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => m.mutate()} disabled={m.isPending || delta === 0}>
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FraudTab() {
  const qc = useQueryClient();
  const listFn = useServerFn(listFraudFlags);
  const scanFn = useServerFn(runFraudScan);
  const reviewFn = useServerFn(reviewFraudFlag);
  const { data: flags } = useQuery({ queryKey: ["fraudFlags"], queryFn: () => listFn() });

  const scan = useMutation({
    mutationFn: () => scanFn(),
    onSuccess: (r) => {
      toast.success(`Scan complete — ${r.created} new flag(s)`);
      qc.invalidateQueries({ queryKey: ["fraudFlags"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const review = useMutation({
    mutationFn: (v: { flagId: string; verdict: "legitimate" | "banned" }) => reviewFn({ data: v }),
    onSuccess: () => {
      toast.success("Reviewed");
      qc.invalidateQueries({ queryKey: ["fraudFlags"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="font-semibold" style={{ color: "#1A1A1A" }}>AI abuse & fraud detection</h3>
          <p className="text-xs" style={{ color: "#6B6B6B" }}>
            Rules run over real activity: message spikes, rapid app generation, brute force, impossible travel, many IPs.
          </p>
        </div>
        <Button onClick={() => scan.mutate()} disabled={scan.isPending}>
          {scan.isPending ? "Scanning…" : "Run scan"}
        </Button>
      </div>
      <div className="space-y-2">
        {(flags ?? []).map((f) => (
          <div
            key={f.id}
            className="flex items-center justify-between rounded-lg border p-3"
            style={{ borderColor: "#E5E5E0" }}
          >
            <div>
              <div className="flex items-center gap-2">
                <Badge variant={f.severity === "critical" ? "destructive" : "secondary"}>{f.severity}</Badge>
                <span className="font-medium" style={{ color: "#1A1A1A" }}>{f.rule}</span>
                <span className="text-xs" style={{ color: "#6B6B6B" }}>{f.status}</span>
              </div>
              <div className="mt-1 text-xs" style={{ color: "#6B6B6B" }}>
                user {f.user_id.slice(0, 8)}… · {JSON.stringify(f.details)}
              </div>
            </div>
            {f.status === "pending" && (
              <div className="flex gap-1">
                <Button size="sm" variant="outline" onClick={() => review.mutate({ flagId: f.id, verdict: "legitimate" })}>
                  Legit
                </Button>
                <Button size="sm" variant="outline" className="text-red-600" onClick={() => review.mutate({ flagId: f.id, verdict: "banned" })}>
                  Ban
                </Button>
              </div>
            )}
          </div>
        ))}
        {flags && flags.length === 0 && (
          <p className="py-6 text-center text-sm" style={{ color: "#6B6B6B" }}>
            No flags. Run a scan to check for abuse.
          </p>
        )}
      </div>
    </Card>
  );
}

function ActivityTab() {
  const fn = useServerFn(listActivity);
  const { data, isError, error } = useQuery({ queryKey: ["activityLog"], queryFn: () => fn({ data: {} }) });
  return (
    <Card>
      <h3 className="mb-3 font-semibold" style={{ color: "#1A1A1A" }}>Recent activity</h3>
      {isError && <ErrorBanner error={error} />}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left" style={{ borderColor: "#E5E5E0", color: "#6B6B6B" }}>
              <th className="py-2 pr-3 font-medium">When</th>
              <th className="py-2 pr-3 font-medium">Action</th>
              <th className="py-2 pr-3 font-medium">User</th>
              <th className="py-2 pr-3 font-medium">IP</th>
              <th className="py-2 pr-3 font-medium">Country</th>
            </tr>
          </thead>
          <tbody>
            {(data ?? []).map((r) => (
              <tr key={r.id} className="border-b" style={{ borderColor: "#F0F0EC" }}>
                <td className="py-2 pr-3">{new Date(r.created_at).toLocaleString()}</td>
                <td className="py-2 pr-3">{r.action_type}</td>
                <td className="py-2 pr-3">{r.user_id?.slice(0, 8)}…</td>
                <td className="py-2 pr-3">{r.ip ?? "—"}</td>
                <td className="py-2 pr-3">{r.country ?? "—"}</td>
              </tr>
            ))}
            {data && data.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center" style={{ color: "#6B6B6B" }}>
                  No activity logged yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function AuditTab() {
  const fn = useServerFn(listAudit);
  const { data, isError, error } = useQuery({ queryKey: ["auditLog"], queryFn: () => fn() });
  return (
    <Card>
      <h3 className="mb-3 font-semibold" style={{ color: "#1A1A1A" }}>Admin audit trail</h3>
      {isError && <ErrorBanner error={error} />}
      <div className="space-y-2">
        {(data ?? []).map((r) => (
          <div key={r.id} className="rounded-lg border p-3 text-sm" style={{ borderColor: "#E5E5E0" }}>
            <div className="flex justify-between">
              <span className="font-medium" style={{ color: "#1A1A1A" }}>{r.action}</span>
              <span className="text-xs" style={{ color: "#6B6B6B" }}>{new Date(r.created_at).toLocaleString()}</span>
            </div>
            <div className="mt-1 text-xs" style={{ color: "#6B6B6B" }}>
              admin {r.admin_id.slice(0, 8)}… → {r.target_user_id ? `${r.target_user_id.slice(0, 8)}…` : "—"} · {JSON.stringify(r.details)}
            </div>
          </div>
        ))}
        {data && data.length === 0 && (
          <p className="py-6 text-center text-sm" style={{ color: "#6B6B6B" }}>No admin actions logged.</p>
        )}
      </div>
    </Card>
  );
}

// ─── Broadcast: send an announcement to every signed-in user ────────────────
function BroadcastTab() {
  const send = useServerFn(sendBroadcast);
  const list = useServerFn(listBroadcasts);
  const qc = useQueryClient();
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  const { data } = useQuery({ queryKey: ["adminBroadcasts"], queryFn: () => list() });

  const mutation = useMutation({
    mutationFn: () =>
      send({ data: { description: description.trim(), imageUrl: imageUrl.trim() || null } }),
    onSuccess: () => {
      toast.success("Announcement sent to all users");
      setDescription("");
      setImageUrl("");
      qc.invalidateQueries({ queryKey: ["adminBroadcasts"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not send"),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <EmailBlastCard />
      <UpdateEmailCard />

      <Card>
        <h2 className="mb-3 text-sm font-semibold">New announcement</h2>
        <Label className="text-xs">Image URL (optional)</Label>
        <Input
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
          placeholder="https://…"
          className="mb-3 mt-1"
        />
        <Label className="text-xs">Message</Label>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={5}
          placeholder="What do you want every user to see?"
          className="mt-1"
        />
        <Button
          className="mt-3 w-full"
          disabled={!description.trim() || mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending ? "Sending…" : "Send to all users"}
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">
          Appears instantly as a popup for every signed-in user, once per person.
        </p>
      </Card>

      <Card>
        <h2 className="mb-3 text-sm font-semibold">Recent announcements</h2>
        <div className="space-y-3">
          {(data?.broadcasts ?? []).length === 0 && (
            <p className="text-xs text-muted-foreground">Nothing sent yet.</p>
          )}
          {(data?.broadcasts ?? []).map((b: { id: string; description: string; image_url: string | null; sent_at: string }) => (
            <div key={b.id} className="rounded-lg border p-3" style={{ borderColor: "#E5E5E0" }}>
              <p className="text-[11px] text-muted-foreground">
                {new Date(b.sent_at).toLocaleString()}
              </p>
              <p className="mt-1 text-sm">{b.description}</p>
              {b.image_url && (
                <img src={b.image_url} alt="Announcement" loading="lazy" className="mt-2 max-h-32 rounded-md object-cover" />
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}



// ─── Update email studio: compose, preview, and send to any audience ─────────
const PRESET_BANNERS: { label: string; url: string }[] = [
  { label: "The orb", url: "https://media.base44.com/images/public/6a6701a282ff3c2def939306/51179a1c9_generated_image.png" },
  { label: "Weekly digest", url: "https://media.base44.com/images/public/6a6701a282ff3c2def939306/4c192fc6b_generated_image.png" },
  { label: "Feature launch", url: "https://media.base44.com/images/public/6a6701a282ff3c2def939306/d39a0ea36_generated_image.png" },
  { label: "Speed boost", url: "https://media.base44.com/images/public/6a6701a282ff3c2def939306/20b147864_generated_image.png" },
  { label: "Celebration", url: "https://media.base44.com/images/public/6a6701a282ff3c2def939306/af1dc174d_generated_image.png" },
  { label: "New release", url: "https://media.base44.com/images/public/6a6701a282ff3c2def939306/33447a033_generated_image.png" },
];

const PREVIEW_TIERS: { tier: Tier; label: string }[] = [
  { tier: "user", label: "User view" },
  { tier: "staff", label: "Staff view" },
  { tier: "admin", label: "Admin view" },
];

function UpdateEmailCard() {
  const send = useServerFn(sendUpdateEmail);
  const qc = useQueryClient();
  const counts = useServerFn(updateEmailAudienceCounts);
  const [title, setTitle] = useState("");
  const [version, setVersion] = useState("");
  const [userSummary, setUserSummary] = useState("");
  const [staffNotes, setStaffNotes] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [bannerUrls, setBannerUrls] = useState<string[]>([]);
  const [customUrl, setCustomUrl] = useState("");
  const [previewTier, setPreviewTier] = useState<Tier>("user");

  const { data: rc } = useQuery({
    queryKey: ["updateEmailCounts"],
    queryFn: () => counts(),
    refetchOnWindowFocus: false,
  });

  const fire = (test: boolean, audience: Audience) =>
    send({
      data: {
        title: title.trim(),
        version: version.trim(),
        userSummary: userSummary.trim(),
        staffNotes: staffNotes.trim() || null,
        adminNotes: adminNotes.trim() || null,
        bannerUrls,
        audience,
        test,
      },
    });

  const testM = useMutation({
    mutationFn: (audience: Audience) => fire(true, audience),
    onSuccess: (r) => {
      if (!r.test) return;
      toast.success(`Test sent to ${r.sentTo} — ${r.sent} preview${r.sent === 1 ? "" : "s"}`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not send test"),
  });
  const sendM = useMutation({
    mutationFn: (audience: Audience) => fire(false, audience),
    onSuccess: (r) => {
      if (r.test) return;
      const n = r.sent.user + r.sent.staff + r.sent.admin;
      if (n === 0) return;
      toast.success(`Delivered to ${n} recipient${n === 1 ? "" : "s"}`);
      qc.invalidateQueries({ queryKey: ["updateEmailCounts"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not send"),
  });

  const busy = testM.isPending || sendM.isPending;
  const ready = title.trim() && version.trim() && userSummary.trim();

  const toggleBanner = (url: string) =>
    setBannerUrls((prev) =>
      prev.includes(url) ? prev.filter((u) => u !== url) : prev.length >= 4 ? prev : [...prev, url],
    );

  const addCustom = () => {
    const u = customUrl.trim();
    if (!u) return;
    if (!/^https?:\/\//.test(u)) {
      toast.error("Banner URL must start with http(s)://");
      return;
    }
    setBannerUrls((prev) => (prev.includes(u) || prev.length >= 4 ? prev : [...prev, u]));
    setCustomUrl("");
  };

  const previewHtml = emailHtml({
    tier: previewTier,
    title: title.trim() || "Your update title",
    version: version.trim() || "1.0.0",
    userSummary: userSummary.trim() || "What users see goes here. Separate paragraphs with a blank line.",
    staffNotes: staffNotes.trim() || null,
    adminNotes: adminNotes.trim() || null,
    bannerUrls,
  });

  return (
    <Card className="lg:col-span-2">
      <h2 className="mb-1 text-sm font-semibold">Update announcement email</h2>
      <p className="mb-3 text-xs text-muted-foreground">
        Compose once, preview exactly what sends, then pick an audience below. Staff get extra
        notes; admins and the owner get the full internal picture.
      </p>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-1">
              <Label className="text-xs">Version</Label>
              <Input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="2.4.0" className="mt-1" />
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="The living sky, Codex-style runs & more" className="mt-1" />
            </div>
          </div>
          <div>
            <Label className="text-xs">What users see (summary)</Label>
            <Textarea
              value={userSummary}
              onChange={(e) => setUserSummary(e.target.value)}
              rows={6}
              placeholder="What shipped, in plain words. Separate paragraphs with a blank line."
              className="mt-1"
            />
          </div>
          <div>
            <Label className="text-xs">Staff notes (staff + admins see this)</Label>
            <Textarea value={staffNotes} onChange={(e) => setStaffNotes(e.target.value)} rows={4} placeholder="Optional — what staff should watch for, how to answer questions." className="mt-1" />
          </div>
          <div>
            <Label className="text-xs">Admin notes (admins + owner only)</Label>
            <Textarea value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} rows={4} placeholder="Optional — internal context, metrics, follow-ups." className="mt-1" />
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Banner — one-click photos (up to 4)</Label>
            <div className="mt-1 grid grid-cols-3 gap-2">
              {PRESET_BANNERS.map((b) => {
                const on = bannerUrls.includes(b.url);
                return (
                  <button
                    key={b.url}
                    type="button"
                    onClick={() => toggleBanner(b.url)}
                    className="group relative overflow-hidden rounded-lg border-2 transition"
                    style={{ borderColor: on ? "#4F46E5" : "#E5E5E0" }}
                    title={b.label}
                  >
                    <img src={b.url} alt={b.label} loading="lazy" className="h-16 w-full object-cover" />
                    <span className="absolute bottom-0 left-0 right-0 bg-black/55 px-1 py-0.5 text-[10px] font-medium text-white">
                      {b.label}
                    </span>
                    {on && (
                      <span className="absolute right-1 top-1 rounded-full bg-indigo-600 px-1.5 text-[10px] font-bold text-white">✓</span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex gap-2">
              <Input
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCustom()}
                placeholder="…or paste your own image URL"
                className="text-xs"
              />
              <Button type="button" variant="outline" onClick={addCustom} disabled={bannerUrls.length >= 4}>
                Add
              </Button>
            </div>
            {bannerUrls.length > 0 && (
              <p className="mt-1 text-[11px] text-muted-foreground">{bannerUrls.length}/4 selected — tap to remove.</p>
            )}
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <Label className="text-xs">Live preview</Label>
              <div className="flex gap-1">
                {PREVIEW_TIERS.map((t) => (
                  <button
                    key={t.tier}
                    type="button"
                    onClick={() => setPreviewTier(t.tier)}
                    className="rounded-full px-2 py-0.5 text-[11px] font-medium transition"
                    style={{
                      background: previewTier === t.tier ? "#1A1A1A" : "transparent",
                      color: previewTier === t.tier ? "#fff" : "#6B6B6B",
                      border: "1px solid #E5E5E0",
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-hidden rounded-lg border" style={{ borderColor: "#E5E5E0" }}>
              <iframe
                title="Email preview"
                srcDoc={previewHtml}
                // The preview is a static email render (no scripts, no
                // forms). Without a sandbox, a srcDoc frame shares the
                // admin console's origin, so any future markup slip in the
                // template would run as the admin. sandbox="" keeps it inert.
                sandbox=""
                className="h-[420px] w-full"
                style={{ border: 0 }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <AudienceSection
          title="Admins only"
          desc="Owner and admins only. Perfect for internal change briefings before anything goes public."
          count={rc ? `${rc.admin}` : "…"}
          ready={!!ready}
          busy={busy}
          pendingAudience={testM.isPending || sendM.isPending}
          onTest={() => testM.mutate("admins")}
          onSend={() => sendM.mutate("admins")}
          sendLabel="Send to admins"
        />
        <AudienceSection
          title="Users + admins"
          desc="Everyone — users get the summary, staff their notes, admins the full picture. The classic release blast."
          count={rc ? `${rc.total}` : "…"}
          ready={!!ready}
          busy={busy}
          pendingAudience={testM.isPending || sendM.isPending}
          onTest={() => testM.mutate("all")}
          onSend={() => sendM.mutate("all")}
          sendLabel="Send to everyone"
        />
        <AudienceSection
          title="Users only"
          desc="Regular users only — no staff, no admins. Cleanest signal for public-facing news."
          count={rc ? `${rc.user}` : "…"}
          ready={!!ready}
          busy={busy}
          pendingAudience={testM.isPending || sendM.isPending}
          onTest={() => testM.mutate("users")}
          onSend={() => sendM.mutate("users")}
          sendLabel="Send to users"
        />
      </div>
    </Card>
  );
}

function AudienceSection({
  title,
  desc,
  count,
  ready,
  busy,
  pendingAudience,
  onTest,
  onSend,
  sendLabel,
}: {
  title: string;
  desc: string;
  count: string;
  ready: boolean;
  busy: boolean;
  pendingAudience: boolean;
  onTest: () => void;
  onSend: () => void;
  sendLabel: string;
}) {
  return (
    <div className="rounded-xl border p-3" style={{ borderColor: "#E5E5E0" }}>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span
          className="rounded-full px-2 py-0.5 text-[11px] font-bold"
          style={{ background: "#FAFAF8", color: "#1A1A1A", border: "1px solid #E5E5E0" }}
        >
          {count} recipients
        </span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{desc}</p>
      <div className="mt-2 flex flex-col gap-1.5">
        <Button variant="outline" size="sm" disabled={!ready || busy || pendingAudience} onClick={onTest}>
          Send test to me
        </Button>
        <Button size="sm" disabled={!ready || busy || pendingAudience} onClick={onSend}>
          {sendLabel}
        </Button>
      </div>
    </div>
  );
}


function SplashTab() {
  const getAdmin = useServerFn(getAdminSplash);
  const upload = useServerFn(uploadSplashImage);
  const save = useServerFn(saveSplash);
  const qc = useQueryClient();

  const [imageUrl, setImageUrl] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState(8);
  const [busy, setBusy] = useState(false);

  const { data } = useQuery({
    queryKey: ["adminSplash"],
    queryFn: () => getAdmin(),
  });
  const current = (data?.splash ?? null) as
    | { id: string; imageUrl: string; title: string; description: string | null; durationSeconds: number; active: boolean }
    | null;

  // Seed the form with the latest splash the first time it loads.
  const seeded = useRef(false);
  useEffect(() => {
    if (current && !seeded.current) {
      seeded.current = true;
      setImageUrl(current.imageUrl || "");
      setTitle(current.title || "");
      setDescription(current.description || "");
      setDuration(current.durationSeconds || 8);
    }
  }, [current]);

  const readFileAsBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const comma = result.indexOf(",");
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = () => reject(new Error("Could not read the file."));
      reader.readAsDataURL(file);
    });

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
      toast.error("Choose a JPG, PNG, WebP or GIF image.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Image is larger than 4 MB.");
      return;
    }
    setBusy(true);
    try {
      const base64 = await readFileAsBase64(file);
      const res = await upload({ data: { base64, contentType: file.type } });
      setImageUrl(res.url);
      toast.success("Banner uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const publish = useMutation({
    mutationFn: () =>
      save({
        data: {
          active: true,
          imageUrl: imageUrl.trim() || undefined,
          title: title.trim() || undefined,
          description: description.trim() ? description.trim() : null,
          durationSeconds: duration,
        },
      }),
    onSuccess: () => {
      toast.success("Splash published — every visitor sees it once");
      qc.invalidateQueries({ queryKey: ["adminSplash"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not publish"),
  });

  const deactivate = useMutation({
    mutationFn: () => save({ data: { active: false } }),
    onSuccess: () => {
      toast.success("Splash deactivated");
      qc.invalidateQueries({ queryKey: ["adminSplash"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not deactivate"),
  });

  return (
    <Card>
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-sm font-semibold">One-time splash</h2>
        {current?.active ? (
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-400">
            Live — visitors see it once
          </span>
        ) : null}
      </div>
      <p className="mb-4 text-xs text-white/50">
        Banner + headline + description shown to every visitor exactly one time. Sign-in is not
        required. A newly published splash appears once again for everyone.
      </p>

      <div className="grid gap-4">
        <div>
          <Label className="text-xs">Banner picture</Label>
          <div className="mt-2 flex items-center gap-3">
            <label className="cursor-pointer rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-white/85">
              {busy ? "Uploading…" : "Choose from gallery"}
              <input type="file" accept="image/*" className="hidden" onChange={onPick} disabled={busy} />
            </label>
            {imageUrl ? (
              <img src={imageUrl} alt="Splash banner" className="h-16 w-28 rounded-lg object-cover ring-1 ring-white/15" />
            ) : (
              <span className="text-xs text-white/40">No banner yet</span>
            )}
          </div>
        </div>

        <div>
          <Label className="text-xs">Headline (title)</Label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Black Whole just leveled up"
            className="mt-1"
          />
        </div>

        <div>
          <Label className="text-xs">Description</Label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="What should the visitor read below the headline?"
            className="mt-1"
          />
        </div>

        <div className="max-w-[220px]">
          <Label className="text-xs">Duration (seconds)</Label>
          <Input
            type="number"
            min={3}
            max={60}
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value) || 8)}
            className="mt-1"
          />
          <p className="mt-1 text-xs text-white/40">The splash closes itself after this many seconds.</p>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <button
            onClick={() => publish.mutate()}
            disabled={busy || publish.isPending || !imageUrl.trim() || !title.trim()}
            className="rounded-full bg-emerald-500 px-5 py-2 text-sm font-semibold text-black transition hover:bg-emerald-400 disabled:opacity-40"
          >
            {publish.isPending ? "Publishing…" : "Publish splash"}
          </button>
          {current?.active ? (
            <button
              onClick={() => deactivate.mutate()}
              disabled={deactivate.isPending}
              className="rounded-full border border-white/15 px-4 py-2 text-sm text-white/70 transition hover:bg-white/5"
            >
              {deactivate.isPending ? "Removing…" : "Deactivate"}
            </button>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

// ─── Email everyone: the festival blast, owner only ───────────────────────────
function EmailBlastCard() {
  const count = useServerFn(countEmailRecipients);
  const sendBlast = useServerFn(sendEmailBlast);
  const [videoUrl, setVideoUrl] = useState("");
  const [confirming, setConfirming] = useState(false);

  const { data: audience } = useQuery({
    queryKey: ["emailBlastCount"],
    queryFn: () => count(),
    retry: false,
  });

  const mutation = useMutation({
    mutationFn: () => sendBlast({ data: { videoUrl: videoUrl.trim() || null } }),
    onSuccess: (r) => {
      toast.success(`Diwali email sent to ${r.sent} of ${r.recipients} people`);
      setConfirming(false);
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Could not send the email"),
  });

  return (
    <Card>
      <h2 className="text-sm font-semibold">Happy Diwali email</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        A gold-on-black greeting with a video card, sent from updates@mail.blackwhole.online to
        every confirmed account.
      </p>

      <Label className="mt-3 block text-xs">Subject</Label>
      <p className="mt-1 text-sm">Happy Diwali from Black Whole</p>

      <Label className="mt-3 block text-xs">Video link (the play card opens this)</Label>
      <Input
        value={videoUrl}
        onChange={(e) => setVideoUrl(e.target.value)}
        placeholder="https://… the Diwali video"
        className="mt-1"
      />

      <div className="mt-3 rounded-lg border p-3 text-xs" style={{ borderColor: "#E5E5E0" }}>
        <span className="font-semibold">
          {audience ? `${audience.recipients} people` : "Counting…"}
        </span>{" "}
        will receive it (confirmed addresses only).
      </div>

      {!confirming ? (
        <Button
          className="mt-3 w-full"
          variant="outline"
          disabled={!audience || audience.recipients === 0 || mutation.isPending}
          onClick={() => setConfirming(true)}
        >
          Send Diwali email to everyone
        </Button>
      ) : (
        <div className="mt-3 space-y-2">
          <p className="text-xs font-medium" style={{ color: "#B45309" }}>
            This sends a real email to {audience?.recipients ?? 0} people and cannot be undone.
          </p>
          <div className="flex gap-2">
            <Button
              className="flex-1"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              {mutation.isPending ? "Sending…" : "Yes, send it"}
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
