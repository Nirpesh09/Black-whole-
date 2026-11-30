import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Trophy } from "lucide-react";
import { getBadgeState } from "@/lib/rewards.functions";
import { BadgeMedal, tierLabel } from "@/components/rewards/BadgeMedal";

export const Route = createFileRoute("/_authenticated/badges")({
  head: () => ({
    meta: [
      { title: "Your badges — Black Whole builder achievements" },
      {
        name: "description",
        content:
          "Track every Black Whole achievement: builds shipped, publish streaks and Founder Tier progress, all earned from real activity.",
      },
      { property: "og:title", content: "Your badges — Black Whole builder achievements" },
      {
        property: "og:description",
        content: "Real milestones, real badges. See what you've unlocked on Black Whole.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BadgesPage,
});

function BadgesPage() {
  const fetchState = useServerFn(getBadgeState);
  const { data, isLoading } = useQuery({
    queryKey: ["badge-state"],
    queryFn: () => fetchState(),
  });

  // The owner badge is one-of-a-kind: only its holder ever sees it listed.
  const badges = (data?.badges ?? []).filter((b) => b.badge.tier !== "owner" || b.earned);
  const earned = badges.filter((b) => b.earned).length;
  const total = badges.length;

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <Link
          to="/" onClick={(e) => { if (typeof window !== 'undefined' && window.history.length > 1) { e.preventDefault(); window.history.back(); } }}
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <div className="mb-6 ml-4 inline-flex gap-4 text-sm font-medium">
          <Link to="/profile" className="text-primary hover:underline">
            Edit public profile
          </Link>
          <Link to="/people" className="text-primary hover:underline">
            Browse creators
          </Link>
        </div>


        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex sm:justify-between">
          <div className="min-w-0">
            <h1 className="truncate text-3xl font-bold tracking-tight text-foreground">Badges</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Earned from real activity — builds you shipped, sites you published, days you showed up.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3">
            <Trophy className="h-5 w-5 text-primary" />
            <span className="text-sm font-semibold text-foreground">
              {earned}/{total}
            </span>
          </div>
        </header>

        {isLoading ? (
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-52 animate-pulse rounded-2xl border border-border bg-muted/40" />
            ))}
          </div>
        ) : (
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {badges.map(({ badge, earned: got, progress, target, earnedAt }) => {
              const pct = target > 0 ? Math.min(100, Math.round((progress / target) * 100)) : 0;
              return (
                <article
                  key={badge.id}
                  className={`rounded-2xl border p-6 text-center transition ${
                    got
                      ? "border-primary/40 bg-card shadow-sm"
                      : "border-border bg-muted/20"
                  }`}
                >
                  <div className="mx-auto w-fit">
                    <BadgeMedal tier={badge.tier} locked={!got} />
                  </div>
                  <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    {tierLabel(badge.tier)}
                  </p>
                  <h2 className="mt-0.5 text-base font-semibold text-foreground">{badge.name}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">{badge.description}</p>

                  {got ? (
                    <p className="mt-4 text-xs font-medium text-primary">
                      Unlocked{earnedAt ? ` · ${new Date(earnedAt).toLocaleDateString()}` : ""}
                    </p>
                  ) : (
                    <div className="mt-4">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="mt-1.5 text-[11px] text-muted-foreground">
                        {progress} / {target}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
