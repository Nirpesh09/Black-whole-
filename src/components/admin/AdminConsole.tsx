import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { sendBroadcast, listBroadcasts } from "@/lib/rewards.functions";
import { sendUpdateEmail } from "@/lib/update-email.functions";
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

// Rendered only behind the isolated admin gate at /secure-admin-access.


const TABS = [
  "Overview",
  "Health",
  "Users",
  "User detail",
  "AI Detection",
  "Activity",
  "Audit",
  "Broadcast",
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

  return (
    <div className="min-h-screen" style={{ background: "#FAFAF8" }}>
      <header className="border-b bg-white px-6 py-4" style={{ borderColor: "#E5E5E0" }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div>
            <h1 className="text-xl font-bold" style={{ color: "#1A1A1A" }}>
              Admin Control Center
            </h1>
            <p className="text-xs" style={{ color: "#6B6B6B" }}>
              User management · AI detection · credits · audit trail
            </p>
          </div>
          <Link to="/agent" className="text-sm font-medium text-[#6366F1]">
            ← Black Whole
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-4">
        <div className="mb-5 flex gap-1 rounded-xl border bg-white p-1" style={{ borderColor: "#E5E5E0" }}>
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className="flex-1 rounded-lg px-3 py-2 text-sm font-medium transition"
              style={
                tab === t
                  ? { background: "#6366F1", color: "#fff" }
                  : { color: "#6B6B6B", background: "transparent" }
              }
            >
              {t}
            </button>
          ))}
        </div>

        {tab === "Overview" && <OverviewTab />}
        {tab === "Health" && <HealthTab />}
        {tab === "User detail" && <UserDetailTab />}
        {tab === "Owner" && <OwnerTab />}
        {tab === "Users" && <UsersTab />}
        {tab === "AI Detection" && <FraudTab />}
        {tab === "Activity" && <ActivityTab />}
        {tab === "Audit" && <AuditTab />}
        {tab === "Broadcast" && <BroadcastTab />}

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
  const { data: users, isError, error } = useQuery({ queryKey: ["adminUsers", ""], queryFn: () => fn({ data: {} }) });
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
    mutationFn: (id: string) => banFn({ data: { userId: id, reason: "Banned by admin" } }),
    onSuccess: () => {
      toast.success("User banned & projects archived");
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
                          if (confirm(`Ban ${u.email}? This archives all their projects.`)) ban.mutate(u.id);
                        }}
                      >
                        Ban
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


// ─── Update email: tiered announcement email for major releases ─────────────
function UpdateEmailCard() {
  const send = useServerFn(sendUpdateEmail);
  const [title, setTitle] = useState("");
  const [version, setVersion] = useState("");
  const [userSummary, setUserSummary] = useState("");
  const [staffNotes, setStaffNotes] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [bannerUrls, setBannerUrls] = useState("");

  const banners = bannerUrls
    .split(/\n/)
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, 4);

  const fire = (test: boolean) =>
    send({
      data: {
        title: title.trim(),
        version: version.trim(),
        userSummary: userSummary.trim(),
        staffNotes: staffNotes.trim() || null,
        adminNotes: adminNotes.trim() || null,
        bannerUrls: banners,
        test,
      },
    });

  const testM = useMutation({
    mutationFn: () => fire(true),
    onSuccess: (r) => {
      if (!r.test) return;
      toast.success(`Test sent to ${r.sentTo} — ${r.sent} tier previews`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not send test"),
  });
  const sendM = useMutation({
    mutationFn: () => fire(false),
    onSuccess: (r) => {
      if (r.test) return;
      toast.success(
        `Sent to ${r.sent.user} users, ${r.sent.staff} staff, ${r.sent.admin} admins${
          r.failed.user + r.failed.staff + r.failed.admin ? " (some failed)" : ""
        }`,
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not send"),
  });

  const busy = testM.isPending || sendM.isPending;
  const ready = title.trim() && version.trim() && userSummary.trim();

  return (
    <Card className="lg:col-span-2">
      <h2 className="mb-1 text-sm font-semibold">Update announcement email</h2>
      <p className="mb-3 text-xs text-muted-foreground">
        Every registered user gets the summary; staff get extra notes; admins and the owner get
        the full internal picture. Send a test to yourself first.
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
        </div>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Banner image URLs (one per line, up to 4)</Label>
            <Textarea
              value={bannerUrls}
              onChange={(e) => setBannerUrls(e.target.value)}
              rows={2}
              placeholder={"https://…/banner-1.png\nhttps://…/banner-2.png"}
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
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" disabled={!ready || busy} onClick={() => testM.mutate()}>
          {testM.isPending ? "Sending…" : "Send test to me"}
        </Button>
        <Button disabled={!ready || busy} onClick={() => sendM.mutate()}>
          {sendM.isPending ? "Sending to everyone…" : "Send to everyone"}
        </Button>
      </div>
      {banners.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {banners.map((u) => (
            <img key={u} src={u} alt="banner" loading="lazy" className="h-20 rounded-md border object-cover" style={{ borderColor: "#E5E5E0" }} />
          ))}
        </div>
      )}
    </Card>
  );
}
