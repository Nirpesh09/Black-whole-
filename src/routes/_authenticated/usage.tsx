import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Zap, TrendingDown, Calendar, ArrowLeft, AlertTriangle, CheckCircle2 } from "lucide-react";
import { CosmicWordmark } from "@/components/cosmic/cosmic-logo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { getUsageStats } from "@/lib/user.functions";

export const Route = createFileRoute("/_authenticated/usage")({
  component: UsagePage,
});

function UsagePage() {
  const { data, isLoading } = useQuery({
    queryKey: ["usage-stats"],
    queryFn: () => getUsageStats(),
  });

  const usedPct = data?.usedPercent ?? 0;
  const isLow = usedPct >= 80;
  const nextReset = data?.nextReset
    ? new Date(data.nextReset).toLocaleDateString("en-US", { month: "long", day: "numeric" })
    : "—";

  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-border/60 bg-background/80 px-6 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <Link to="/" className="text-muted-foreground hover:text-foreground">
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
            Your monthly AI build allowance. Resets on the 1st of each month.
          </p>

          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl bg-secondary" />
              ))}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Balance card */}
              <div className="rounded-2xl border border-border/60 bg-card p-6">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                      <Zap className="h-4 w-4 text-primary" />
                    </div>
                    <span className="text-sm font-medium">Current balance</span>
                  </div>
                  {isLow ? (
                    <span className="flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 border border-amber-200">
                      <AlertTriangle className="h-3 w-3" />
                      Low usage — {100 - usedPct}% remaining
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
                      <CheckCircle2 className="h-3 w-3" />
                      Good standing
                    </span>
                  )}
                </div>

                <div className="mb-3 flex items-end gap-2">
                  <span className="text-4xl font-bold">{data?.balance ?? 0}</span>
                  <span className="mb-1 text-sm text-muted-foreground">
                    / {data?.monthlyAllowance ?? 500} credits remaining
                  </span>
                </div>

                {/* Progress bar */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <motion.div
                    className="h-full rounded-full"
                    style={{
                      background: isLow
                        ? "linear-gradient(90deg, #F59E0B, #EF4444)"
                        : "linear-gradient(90deg, #6366F1, #8B5CF6)",
                    }}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(100, 100 - usedPct)}%` }}
                    transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                  <span>{usedPct}% used this month</span>
                  <span>{data?.monthlySpend ?? 0} credits spent</span>
                </div>
              </div>

              {/* Reset date */}
              <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-card/60 p-4">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm font-medium">Next monthly reset</p>
                  <p className="text-xs text-muted-foreground">{nextReset} — allowance refills to {data?.monthlyAllowance ?? 500} credits</p>
                </div>
              </div>

              {/* Recent activity */}
              {(data?.recentActivity ?? []).length > 0 && (
                <div className="rounded-2xl border border-border/60 bg-card overflow-hidden">
                  <div className="flex items-center gap-2 border-b border-border/60 px-5 py-3.5">
                    <TrendingDown className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">Recent activity</span>
                  </div>
                  <div className="divide-y divide-border/40">
                    {(data?.recentActivity ?? []).map((entry, i) => {
                      const isDebit = entry.delta < 0;
                      return (
                        <div key={i} className="flex items-center justify-between px-5 py-3 text-sm">
                          <span className="text-muted-foreground truncate mr-4">{entry.reason}</span>
                          <span
                            className={`shrink-0 font-mono font-medium ${
                              isDebit ? "text-rose-500" : "text-emerald-500"
                            }`}
                          >
                            {isDebit ? "" : "+"}
                            {entry.delta}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Upgrade CTA if getting low */}
              {isLow && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl border border-indigo-200 bg-indigo-50 p-5"
                >
                  <h3 className="mb-1 text-sm font-semibold text-indigo-900">Running low?</h3>
                  <p className="mb-3 text-xs text-indigo-700 leading-relaxed">
                    Upgrade to Pro for unlimited monthly credits, custom domains, and priority generation.
                  </p>
                  <Link
                    to="/pricing"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <Zap className="h-3.5 w-3.5" /> Upgrade to Pro
                  </Link>
                </motion.div>
              )}
            </div>
          )}
        </motion.div>
      </main>
    </div>
  );
}
