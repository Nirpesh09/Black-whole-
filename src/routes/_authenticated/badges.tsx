import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowUpRight, Check, LockKeyhole, RefreshCw } from "lucide-react";
import { BadgeMedal, tierLabel } from "@/components/rewards/BadgeMedal";
import { useBadgeCollection } from "@/hooks/use-badge-collection";
import { BadgeReveal } from "@/components/rewards/BadgeUnlockWatcher";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { BadgeState } from "@/lib/rewards.functions";
import "./badges.css";

export const Route = createFileRoute("/_authenticated/badges")({
  head: () => ({
    meta: [{ title: "Your badges — Black Whole" }, { name: "robots", content: "noindex" }],
  }),
  component: BadgesPage,
});

function destination(item: BadgeState) {
  switch (item.badge.requirement_type) {
    case "verified":
    case "profile_fields":
      return { to: "/profile", label: "Edit profile" } as const;
    case "clean_publishes":
    case "live_portfolio":
      return { to: "/projects", label: "Open projects" } as const;
    case "activity_streak":
      return { to: "/dashboard", label: "Go to dashboard" } as const;
    default:
      return { to: "/dashboard", label: "Start a project" } as const;
  }
}

const filters = ["All", "Earned", "Locked"] as const;
function BadgesPage() {
  const { user } = Route.useRouteContext();
  const { data, isLoading, isError, isFetching, refetch } = useBadgeCollection(user.id, true, true);
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const [selected, setSelected] = useState("");
  const badges = data?.badges ?? [];
  const count = badges.filter((b) => b.earned).length;
  const filtered = badges.filter((b) => filter === "All" || b.earned === (filter === "Earned"));
  const active = badges.find((b) => b.badge.id === selected);
  const action = active && destination(active);
  const next = badges
    .filter((b) => !b.earned && b.target > 0)
    .sort((a, b) => b.progress / b.target - a.progress / a.target || a.target - b.target)[0];
  const featured = next ?? badges[0];
  const percent = badges.length ? Math.round((100 * count) / badges.length) : 0;
  return (
    <main className="bw-vault">
      <div className="vault-content">
        <nav className="mb-8 flex flex-wrap items-center gap-5 text-sm text-muted-foreground">
          <Link
            to="/dashboard"
            className="mr-auto inline-flex items-center gap-2 hover:text-foreground"
          >
            <ArrowLeft size={16} /> Dashboard
          </Link>
          <Link to="/profile" className="hover:text-foreground">
            Profile
          </Link>
          <Link to="/people" className="hover:text-foreground">
            Creators
          </Link>
        </nav>
        <header className="vault-hero">
          <div>
            <div className="vault-kicker">BLACK WHOLE / ACHIEVEMENTS</div>
            <h1>Badge collection</h1>
            <p className="mt-4 text-sm text-zinc-300" aria-live="polite">
              {data
                ? count + " of " + badges.length + " earned"
                : "Your projects, launches and streaks"}
            </p>
            <div className="vault-meter">
              <span style={{ width: percent + "%" }} />
            </div>
          </div>
          {featured && (
            <button
              type="button"
              className="vault-feature"
              onClick={() => setSelected(featured.badge.id)}
            >
              <span className="vault-fan" aria-hidden="true">
                <BadgeMedal tier="platinum" size={95} badgeKey="constellation" animated={false} />
                <BadgeMedal tier="gold" size={95} badgeKey="full_week" animated={false} />
                <BadgeMedal tier={featured.badge.tier} size={132} badgeKey={featured.badge.key} />
              </span>
              <span className="inline-flex items-center gap-1 text-sm">
                {next ? "Up next · " : "Earned · "}
                {featured.badge.name}
                <ArrowUpRight size={15} />
              </span>
            </button>
          )}
        </header>
        <div className="my-7 flex items-center justify-between gap-2">
          <div className="vault-filters" role="group" aria-label="Filter badges">
            {filters.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="inline-flex min-h-10 items-center gap-2 px-2 text-sm text-muted-foreground hover:text-foreground"
            disabled={isFetching}
            onClick={() => void refetch()}
            aria-label="Refresh badges"
          >
            <RefreshCw size={16} className={isFetching ? "motion-safe:animate-spin" : ""} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
        {isError && (
          <p className="py-6 text-sm" role="alert">
            Badges couldn’t refresh.{" "}
            <button type="button" className="underline" onClick={() => void refetch()}>
              Try again
            </button>
          </p>
        )}
        {data && !data.publishingAvailable && (
          <p className="mb-6 text-sm text-muted-foreground">
            Publishing progress is temporarily unavailable. Earned badges are safe.
          </p>
        )}
        {isLoading ? (
          <div className="vault-grid" aria-label="Loading badges">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-64 rounded-3xl bg-muted motion-safe:animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="vault-grid" key={filter}>
            {filtered.map((item, i) => {
              const { badge, progress, target, earned, earnedAt } = item;
              return (
                <button
                  key={badge.id}
                  className="vault-tile"
                  type="button"
                  data-earned={earned}
                  style={{ "--order": Math.min(i, 9) } as CSSProperties}
                  onClick={() => setSelected(badge.id)}
                >
                  <span className="flex items-center justify-between text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
                    {tierLabel(badge.tier)}{" "}
                    {earned ? (
                      <Check size={17} aria-label="Earned" />
                    ) : (
                      <LockKeyhole size={14} aria-label="Locked" />
                    )}
                  </span>
                  <span className="vault-art">
                    <BadgeMedal tier={badge.tier} size={94} locked={!earned} badgeKey={badge.key} />
                  </span>
                  <strong className="text-lg tracking-tight">{badge.name}</strong>
                  <span className="mt-1 block grow text-sm text-muted-foreground">
                    {badge.description}
                  </span>
                  {earned ? (
                    <span className="mt-5 text-xs font-medium">
                      Earned{" "}
                      {earnedAt &&
                        new Date(earnedAt).toLocaleDateString(undefined, {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                    </span>
                  ) : (
                    <span className="mt-5 flex items-center gap-3 text-xs tabular-nums">
                      <span className="vault-meter">
                        <span
                          style={{
                            width: Math.min(100, (100 * progress) / Math.max(target, 1)) + "%",
                          }}
                        />
                      </span>
                      {progress} / {target}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {data && !filtered.length && (
          <div className="py-14 text-center">
            <p>
              {filter === "Earned"
                ? "Create your first project to earn a badge."
                : "You’ve collected every available badge."}
            </p>
            <button type="button" className="mt-4 underline" onClick={() => setFilter("All")}>
              Show all badges
            </button>
          </div>
        )}
      </div>
      <Dialog
        open={!!active}
        onOpenChange={(open) => {
          if (!open) setSelected("");
        }}
      >
        {active && action && (
          <DialogContent className="max-h-[90dvh] w-[min(94vw,416px)] overflow-x-hidden overflow-y-auto rounded-3xl border-white/15 bg-[#081623] p-8 text-center text-white sm:rounded-3xl">
            <BadgeReveal badge={active.badge} />
            <span className="text-xs font-semibold uppercase tracking-widest text-teal-200">
              {tierLabel(active.badge.tier)} · {active.earned ? "Earned" : "Locked"}
            </span>
            <DialogTitle className="text-3xl">{active.badge.name}</DialogTitle>
            <DialogDescription className="text-zinc-300">
              {active.badge.description}
            </DialogDescription>
            {!active.earned && (
              <>
                <span className="text-sm">
                  {active.progress} of {active.target} complete
                </span>
                {active.badge.requirement_type === "activity_streak" && (
                  <span className="text-xs text-zinc-300">Each day starts at midnight UTC.</span>
                )}
                <Link
                  className="rounded-full bg-teal-200 py-3 text-sm font-semibold text-slate-950"
                  to={action.to}
                >
                  {action.label}
                </Link>
              </>
            )}
            {active.earned && (
              <Link to="/profile" className="rounded-full border border-white/25 py-3 text-sm">
                View profile
              </Link>
            )}
          </DialogContent>
        )}
      </Dialog>
    </main>
  );
}
