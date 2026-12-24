import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Zap, TrendingDown, Calendar, ArrowLeft, Infinity as InfinityIcon } from "lucide-react";
import { CosmicWordmark } from "@/components/cosmic/cosmic-logo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { getUsageStats } from "@/lib/user.functions";
import { PLAN_BUILD_ALLOTMENTS } from "@/lib/plans";
import { PAYMENT_PRODUCTS } from "@/lib/payment-catalog";
const CREDIT_TOPUP = PAYMENT_PRODUCTS.credit_pack;
import { useCheckout } from "@/hooks/useCheckout";
import { useAuth } from "@/hooks/use-auth";
import { useMe } from "@/hooks/use-me";

export const Route = createFileRoute("/_authenticated/usage")({
  head: () => ({
    meta: [{ title: "Usage — Black Whole" }, { name: "robots", content: "noindex, follow" },],
    links: [{ rel: "canonical", href: "https://blackwhole.online/usage" }],
  }),
  component: UsagePage,
});

function UsagePage() {
  const { data, isLoading } = useQuery({
    queryKey: ["usage-stats"],
    queryFn: () => getUsageStats(),
  });
  const { startCheckout, loading, pending } = useCheckout();
  const { user } = useAuth();
  const { data: me } = useMe(!!user);
  const isOwner = !!me?.isOwner;

  const plan = data?.plan ?? "free";
  const balance = data?.balance ?? 0;
  const allotment = PLAN_BUILD_ALLOTMENTS[plan] ?? PLAN_BUILD_ALLOTMENTS.free;
  const nextReset = data?.nextReset
    ? new Date(data.nextReset).toLocaleDateString("en-US", { month: "long", day: "numeric" })
    : "—";

  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-border/60 bg-background/80 px-6 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <Link to="/" onClick={(e) => { if (typeof window !== 'undefined' && window.history.length > 1) { e.preventDefault(); window.history.back(); } }} className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <Link to="/"><CosmicWordmark size={24} /></Link>
          <span className="text-sm text-muted-foreground">/ Usage</span>
        </div>
        <UserMenu />
      </header>

      <main className="mx-auto max-w-2xl px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <h1 className="mb-1 text-2xl font-bold">Usage</h1>
          <p className="mb-10 text-sm text-muted-foreground">
            Build credits power every run: a question or a small edit costs 1 credit, a new
            build costs 2, and a deep build costs 4. If a run fails, its credits come back
            automatically. Runs on your own connected keys (Settings → AI Providers) never
            use credits.
          </p>

          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl bg-secondary" />
              ))}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Balance */}
              <div className="rounded-2xl border border-border/60 bg-card p-6">
                <div className="mb-4 flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                    <Zap className="h-4 w-4 text-primary" />
                  </div>
                  <span className="text-sm font-medium">Build credits</span>
                </div>
                <div className="mb-3 flex items-end gap-2">
                  {isOwner ? (
                    <span className="flex items-center gap-2 text-4xl font-bold">
                      <InfinityIcon className="h-8 w-8" /> unlimited
                    </span>
                  ) : (
                    <>
                      <span className="text-4xl font-bold">{balance}</span>
                      <span className="mb-1 text-sm text-muted-foreground">credits available</span>
                    </>
                  )}
                </div>
                {!isOwner && (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Your {plan} plan includes {allotment} credits a month, refreshed on{" "}
                    {nextReset}. If you have more than that, the extra came from top-ups or
                    rewards — those never expire and are never taken away by the monthly
                    refresh.
                  </p>
                )}
              </div>

              {/* Top up */}
              {!isOwner && (
                <div className="rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/10 to-transparent p-5">
                  <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold">
                    <Zap className="h-4 w-4 text-primary" /> Need more right now?
                  </h3>
                  <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
                    Top up {CREDIT_TOPUP.credits} build credits for ₹{CREDIT_TOPUP.amount / 100}. One-time payment — topped-up credits never expire.
                  </p>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => startCheckout("credit_pack")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-cosmic px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    {loading && pending === "credit_pack"
                      ? "Opening checkout…"
                      : `Top up ${CREDIT_TOPUP.credits} credits — ₹${CREDIT_TOPUP.amount / 100}`}
                  </button>
                  <Link
                    to="/pricing"
                    className="ml-3 text-xs font-medium text-muted-foreground underline hover:text-foreground"
                  >
                    Or see plans
                  </Link>
                </div>
              )}

              {/* Reset date — meaningless for the owner (unlimited), so it
                  is hidden there instead of quoting a plan allotment next
                  to an ∞ balance. */}
              {!isOwner && (
                <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-card/60 p-4">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Next monthly refresh</p>
                    <p className="text-xs text-muted-foreground">
                      {nextReset} — your balance tops up to your plan&rsquo;s {allotment} credits
                      if it is below that
                    </p>
                  </div>
                </div>
              )}

              {/* Step charges — the metered half of the system */}
              <div className="overflow-hidden rounded-2xl border border-border/60 bg-card">
                <div className="flex items-center justify-between border-b border-border/60 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-primary" />
                    <span className="text-sm font-medium">Charged for the work</span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {data?.stepChargedThisMonth ?? 0} credits this month
                  </span>
                </div>
                {(data?.stepCharges ?? []).length === 0 ? (
                  <p className="px-5 py-4 text-xs leading-relaxed text-muted-foreground">
                    No step charges yet. Runs pay their class price when they start, then the
                    meter records what the run actually did once it finishes.
                  </p>
                ) : (
                  <div className="divide-y divide-border/40">
                    {(data?.stepCharges ?? []).map((row, i) => (
                      <div key={`${row.runId ?? "run"}-${i}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                        <span className="min-w-0">
                          <span className="block truncate text-foreground">{row.reason}</span>
                          <span className="block text-xs capitalize text-muted-foreground">
                            {row.tier} request · {row.units} work units
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-3">
                          <span className="font-mono text-muted-foreground">
                            {row.charged > 0 ? `-${row.charged}` : "0"}
                          </span>
                          <span className="font-mono text-muted-foreground">
                            {new Date(row.createdAt).toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* How the two charges work */}
              <div className="rounded-2xl border border-border/60 bg-card/60 p-5">
                <h3 className="mb-2 text-sm font-semibold">How a run is charged</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  First, the class price reserves credits the moment a run starts: a question or
                  small edit costs the least, a new build costs more, a deep or game build costs
                  most. Then, when the run finishes, the meter adds the work it actually did:
                  files written, patches, commands run, installs, verification passes, repair
                  passes and continuation rounds, weighted by how demanding your prompt was.
                  A single run is capped at your plan's ceiling, so a loop cannot drain the
                  account, and a failed run is refunded automatically.
                </p>
              </div>

              {/* Recent activity */}
              {(data?.recentActivity ?? []).length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-border/60 bg-card">
                  <div className="flex items-center gap-2 border-b border-border/60 px-5 py-3.5">
                    <TrendingDown className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">Recent activity</span>
                  </div>
                  <div className="divide-y divide-border/40">
                    {(data?.recentActivity ?? []).map((entry, i) => (
                      <div key={i} className="flex items-center justify-between px-5 py-3 text-sm">
                        <span className="mr-4 truncate text-muted-foreground">{entry.reason}</span>
                        <span className="flex shrink-0 items-center gap-3">
                          <span
                            className={`font-mono ${entry.delta > 0 ? "text-emerald-500" : "text-muted-foreground"}`}
                          >
                            {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
                          </span>
                          <span className="font-mono text-muted-foreground">
                            {new Date(entry.created_at).toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </motion.div>
      </main>
    </div>
  );
}
