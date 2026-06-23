import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeft,
  Users,
  LayoutGrid,
  Rocket,
  Coins,
  Gift,
  TrendingUp,
  ShieldCheck,
  Plus,
  Minus,
  Sparkles,
} from "lucide-react";
import { CosmicBackground } from "@/components/cosmic/cosmic-background";
import { CosmicWordmark } from "@/components/cosmic/cosmic-logo";
import { useMe } from "@/hooks/use-me";
import {
  getOwnerStats,
  getOwnerUsers,
  getOwnerProjects,
  ownerGrantCredits,
  ownerSetUserPlan,
} from "@/lib/user.functions";

export const Route = createFileRoute("/_authenticated/owner")({
  head: () => ({ meta: [{ title: "Owner Panel — Cosmic AI" }] }),
  component: OwnerPanel,
});

function StatCard({
  icon: Icon,
  label,
  value,
  tint,
}: {
  icon: typeof Users;
  label: string;
  value: number | string;
  tint: string;
}) {
  return (
    <div className="rounded-2xl border border-border/60 bg-card/50 p-5 backdrop-blur">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className={`h-4 w-4 ${tint}`} /> {label}
      </div>
      <div className="mt-2 font-display text-3xl font-semibold">{value}</div>
    </div>
  );
}

function OwnerPanel() {
  const navigate = useNavigate();
  const { data: me, isLoading } = useMe();

  useEffect(() => {
    if (!isLoading && me && !me.isOwner) navigate({ to: "/" });
  }, [isLoading, me, navigate]);

  const statsQ = useQuery({
    queryKey: ["owner", "stats"],
    queryFn: () => getOwnerStats(),
    enabled: !!me?.isOwner,
  });
  const usersQ = useQuery({
    queryKey: ["owner", "users"],
    queryFn: () => getOwnerUsers(),
    enabled: !!me?.isOwner,
  });
  const projectsQ = useQuery({
    queryKey: ["owner", "projects"],
    queryFn: () => getOwnerProjects(),
    enabled: !!me?.isOwner,
  });

  const qc = useQueryClient();
  const grant = useServerFn(ownerGrantCredits);
  const setUserPlan = useServerFn(ownerSetUserPlan);

  async function adjust(userId: string, amount: number) {
    try {
      await grant({ data: { targetUserId: userId, amount } });
      qc.invalidateQueries({ queryKey: ["owner", "users"] });
      qc.invalidateQueries({ queryKey: ["owner", "stats"] });
      toast.success(`${amount > 0 ? "+" : ""}${amount} credits applied`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function togglePlan(userId: string, plan: string) {
    const next = plan === "pro" ? "free" : "pro";
    try {
      await setUserPlan({ data: { targetUserId: userId, plan: next } });
      qc.invalidateQueries({ queryKey: ["owner", "users"] });
      toast.success(`Plan set to ${next}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  if (isLoading || !me?.isOwner) {
    return (
      <div className="relative flex min-h-screen items-center justify-center">
        <CosmicBackground />
        <CosmicWordmark />
      </div>
    );
  }

  const s = statsQ.data;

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

      <main className="mx-auto max-w-6xl px-4 py-6">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mb-6 flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-cosmic text-white">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-semibold">Owner Panel</h1>
              <p className="text-sm text-muted-foreground">
                Platform control center for {me.profile?.display_name ?? "owner"}.
              </p>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <StatCard icon={Users} label="Users" value={s?.users ?? "—"} tint="text-primary" />
            <StatCard icon={LayoutGrid} label="Projects" value={s?.projects ?? "—"} tint="text-accent" />
            <StatCard icon={Rocket} label="Published" value={s?.published ?? "—"} tint="text-primary" />
            <StatCard icon={Gift} label="Referrals" value={s?.referrals ?? "—"} tint="text-accent" />
            <StatCard icon={Coins} label="Credits in wallets" value={s?.totalCredits ?? "—"} tint="text-primary" />
            <StatCard icon={TrendingUp} label="Credits issued" value={s?.creditsIssued ?? "—"} tint="text-accent" />
            <StatCard icon={TrendingUp} label="Credits spent" value={s?.creditsSpent ?? "—"} tint="text-destructive" />
          </div>

          {/* Users table */}
          <section className="mt-8">
            <h2 className="mb-3 font-display text-lg font-semibold">Users</h2>
            <div className="overflow-x-auto rounded-2xl border border-border/60 bg-card/40">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="border-b border-border/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Credits</th>
                    <th className="px-4 py-3">Projects</th>
                    <th className="px-4 py-3">Referral</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {(usersQ.data ?? []).map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium">{u.display_name ?? "—"}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${
                            u.plan === "pro"
                              ? "bg-accent/15 text-accent"
                              : "bg-secondary text-muted-foreground"
                          }`}
                        >
                          {u.plan === "pro" && <Sparkles className="h-3 w-3" />}
                          {u.plan}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono">{u.balance}</td>
                      <td className="px-4 py-3">{u.projects}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {u.referral_code ?? "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => adjust(u.id, 10)}
                            className="grid h-7 w-7 place-items-center rounded-lg border border-border bg-card hover:bg-secondary"
                            title="Add 10 credits"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => adjust(u.id, -10)}
                            className="grid h-7 w-7 place-items-center rounded-lg border border-border bg-card hover:bg-secondary"
                            title="Remove 10 credits"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => togglePlan(u.id, u.plan)}
                            className="rounded-lg border border-border bg-card px-2 py-1 text-xs hover:bg-secondary"
                          >
                            {u.plan === "pro" ? "→ Free" : "→ Pro"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {usersQ.data?.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">
                        No users yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Projects */}
          <section className="mt-8">
            <h2 className="mb-3 font-display text-lg font-semibold">Recent projects</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {(projectsQ.data ?? []).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-border/60 bg-card/40 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{p.name}</div>
                    <div className="text-xs text-muted-foreground">{p.status}</div>
                  </div>
                  {p.published && p.slug ? (
                    <a
                      href={`/p/${p.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 text-xs text-accent hover:underline"
                    >
                      {p.slug}.cosmic.host
                    </a>
                  ) : (
                    <span className="shrink-0 text-xs text-muted-foreground">draft</span>
                  )}
                </div>
              ))}
            </div>
          </section>
        </motion.div>
      </main>
    </div>
  );
}
