import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Zap, TrendingDown, Calendar, ArrowLeft, Sparkles, Infinity as InfinityIcon } from "lucide-react";
import { CosmicWordmark } from "@/components/cosmic/cosmic-logo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { getUsageStats } from "@/lib/user.functions";
import { ULTRA_PACK } from "@/lib/plans";

export const Route = createFileRoute("/_authenticated/usage")({
  component: UsagePage,
});

function UsagePage() {
  const { data, isLoading } = useQuery({
    queryKey: ["usage-stats"],
    queryFn: () => getUsageStats(),
  });

  const isPremium = data?.isPremium ?? false;
  const ultraRuns = data?.ultraBalance ?? 0;
  const ultraMonthly = data?.ultraMonthly ?? 2;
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
            {isPremium
              ? "Your Premium plan: unlimited standard builds, plus a monthly Ultra-run allowance for frontier models."
              : "Standard builds are not metered. Free builds run on your own provider key; Pro's hosted Power & Max modes are included."}
          </p>

          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl bg-secondary" />
              ))}
            </div>
          ) : isPremium ? (
            <div className="space-y-5">
              {/* Standard builds — unmetered */}
              <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-card/60 p-4">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary">
                  <InfinityIcon className="h-4 w-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm font-medium">Standard builds</p>
                  <p className="text-xs text-muted-foreground">
                    Unlimited — Power & Max modes on hosted keys are included in Premium.
                  </p>
                </div>
              </div>

              {/* Ultra runs card */}
              <div className="rounded-2xl border border-border/60 bg-card p-6">
                <div className="mb-4 flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                    <Sparkles className="h-4 w-4 text-primary" />
                  </div>
                  <span className="text-sm font-medium">Ultra runs</span>
                </div>

                <div className="mb-3 flex items-end gap-2">
                  <span className="text-4xl font-bold">{ultraRuns}</span>
                  <span className="mb-1 text-sm text-muted-foreground">
                    / {ultraMonthly} runs remaining this month
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-muted-foreground">
                  Ultra runs power the frontier model (GPT-6 class). Each Ultra build uses one run.
                  Need more? Top up {ULTRA_PACK.credits} extra runs for ${ULTRA_PACK.price} from the
                  billing tab.
                </p>
              </div>

              {/* Reset date */}
              <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-card/60 p-4">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm font-medium">Next monthly reset</p>
                  <p className="text-xs text-muted-foreground">
                    {nextReset} — Ultra allowance refills to {ultraMonthly} runs
                  </p>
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
                    {(data?.recentActivity ?? []).map((entry, i) => (
                      <div key={i} className="flex items-center justify-between px-5 py-3 text-sm">
                        <span className="text-muted-foreground truncate mr-4">{entry.reason}</span>
                        <span className="shrink-0 font-mono text-muted-foreground">
                          {new Date(entry.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Unmetered card */}
              <div className="rounded-2xl border border-border/60 bg-card p-6">
                <div className="mb-3 flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                    <InfinityIcon className="h-4 w-4 text-primary" />
                  </div>
                  <span className="text-sm font-medium">No credit meter</span>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Standard builds on your plan are included — there is nothing to watch and nothing
                  to run out of. Connect your own provider key in Settings → AI Providers to build
                  on your key, or upgrade to Pro for hosted Power & Max modes.
                </p>
              </div>

              {/* Ultra upsell */}
              <div className="rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/10 to-transparent p-5">
                <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold">
                  <Sparkles className="h-4 w-4 text-primary" /> Want frontier models like GPT-6?
                </h3>
                <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
                  Premium includes {ultraMonthly} Ultra runs a month — the deepest reasoning Black
                  Hole offers — on top of unlimited standard builds.
                </p>
                <Link
                  to="/pricing"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-cosmic px-4 py-2 text-xs font-semibold text-white"
                >
                  <Zap className="h-3.5 w-3.5" /> See plans
                </Link>
              </div>

              {/* Recent activity (if any historical entries exist) */}
              {(data?.recentActivity ?? []).length > 0 && (
                <div className="rounded-2xl border border-border/60 bg-card overflow-hidden">
                  <div className="flex items-center gap-2 border-b border-border/60 px-5 py-3.5">
                    <TrendingDown className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">History</span>
                  </div>
                  <div className="divide-y divide-border/40">
                    {(data?.recentActivity ?? []).map((entry, i) => (
                      <div key={i} className="flex items-center justify-between px-5 py-3 text-sm">
                        <span className="text-muted-foreground truncate mr-4">{entry.reason}</span>
                        <span className="shrink-0 font-mono text-muted-foreground">
                          {new Date(entry.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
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
