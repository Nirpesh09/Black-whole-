import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useFableAccess } from "@/components/agent/FablePicker";
import { getFableStatus } from "@/lib/fable.functions";

/**
 * Sidebar-bottom Fable balance — Ultra + staff only, live from the
 * server (getFableStatus: the same $2 base + purchased balance the
 * picker gate uses). Renders NOTHING for anyone else (same gate as the
 * picker: useFableAccess().show) and nothing while the status is still
 * loading. The owner sees "Unlimited" instead of a number — the $2 cap
 * never applies to them. "Buy more" goes to /pricing, where the real
 * BuyCredits flow sells Fable credit — it is a real link to a real
 * purchase flow, never a dead button. It is hidden for the owner, who
 * has no cap to top up.
 */
export function FableCreditsCard() {
  const { user } = useAuth();
  const fableAccess = useFableAccess();
  const fableStatus = useServerFn(getFableStatus);
  const { data: fable } = useQuery({
    queryKey: ["fable-status"],
    queryFn: () => fableStatus(),
    enabled: !!user,
    staleTime: 30_000,
    retry: false,
  });

  if (!user || !fableAccess.show || !fable) return null;

  const remaining = Math.max(0, fable.limitUsd - fable.spentUsd);
  const usedPct = fable.unlimited
    ? 0
    : fable.limitUsd > 0
      ? Math.min(100, (fable.spentUsd / fable.limitUsd) * 100)
      : 0;

  return (
    <div className="mt-5 border-t border-border pt-4">
      <div className="rounded-lg border border-border bg-muted px-3 py-2.5">
        <p className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          Fable credits
        </p>
        {fable.unlimited ? (
          <>
            <p className="mt-1.5 text-base font-bold text-foreground">Unlimited</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              Owner — no monthly cap. Used ${fable.spentUsd.toFixed(2)} this month.
            </p>
          </>
        ) : (
          <>
            <p className="mt-1.5 text-base font-bold text-foreground">
              ${remaining.toFixed(2)} left
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                of ${fable.limitUsd.toFixed(2)} this month
              </span>
            </p>
            <div
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/10"
              role="progressbar"
              aria-valuenow={Math.round(usedPct)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Fable allowance used this month"
            >
              <div
                className="h-full rounded-full bg-foreground"
                style={{ width: `${usedPct}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
              Used ${fable.spentUsd.toFixed(2)} this month
              {fable.purchasedUsd > 0
                ? ` · includes $${fable.purchasedUsd.toFixed(2)} bought credit`
                : ""}
              .
            </p>
            {fable.exhaustedToday && (
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                The daily Fable allowance is used up on every key — back at 05:30 IST.
              </p>
            )}
            {!fable.allowed && !fable.exhaustedToday && (
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                Monthly allowance reached — buy more or use Auto.
              </p>
            )}
            <Link
              to="/pricing"
              className="mt-2 inline-block text-[12px] font-semibold text-foreground underline underline-offset-2 transition-colors hover:text-foreground/70"
            >
              Buy more Fable credit
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
