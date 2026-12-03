// Buy credits — the Premium-section credit option.
//
// Two credit types, three amount levels (Level 1 is the highest amount):
//   Normal — build credits, 1 credit = 1 build credit. For Premium AND
//     Ultra users. Topped-up credits never expire.
//   Fable  — Fable-model usage credit, 1 credit = $1 of Fable use, added
//     on top of the $2 monthly base allowance. ONLY for Ultra users
//     (the Ultra plan, plus staff: owner / super_admin / admin).
//     Premium users cannot buy Fable credit.
// Levels: Level 1 = 10 credits, Level 2 = 5, Level 3 = 2 (the default).
// Prices come from credit-packs.ts and are always shown before purchase.
//
// Gates are honest, never dead buttons: switching type is always allowed
// (so anyone can see the price and the terms), but Buy is disabled with
// a plain reason when the signed-in user cannot use that type. Nothing
// here auto-buys and nothing changes the agent by itself — picking no
// Fable model still means Auto, exactly as today.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { useCheckout } from "@/hooks/useCheckout";
import { useSubscription } from "@/hooks/useSubscription";
import { useAuth } from "@/hooks/use-auth";
import { useMe } from "@/hooks/use-me";
import { getPremiumStatus } from "@/lib/premium.functions";
import { getFableStatus } from "@/lib/fable.functions";
import {
  CREDIT_LEVELS,
  CREDIT_PACKS,
  DEFAULT_CREDIT_LEVEL,
  packIdFor,
  packPriceLabel,
  type CreditKind,
  type CreditLevel,
} from "@/lib/credit-packs";

export function BuyCredits() {
  const { user } = useAuth();
  const { data: me } = useMe(!!user);
  const { isPremium, subscription, loading: subLoading } = useSubscription();
  const premiumStatus = useServerFn(getPremiumStatus);
  const fableStatus = useServerFn(getFableStatus);
  const { startCheckout, loading, pending } = useCheckout();

  const [kind, setKind] = useState<CreditKind>("normal");
  const [level, setLevel] = useState<CreditLevel>(DEFAULT_CREDIT_LEVEL);

  const { data: premium } = useQuery({
    queryKey: ["premium-status"],
    queryFn: () => premiumStatus(),
    enabled: !!user,
    staleTime: 30_000,
    retry: false,
  });
  const { data: fable } = useQuery({
    queryKey: ["fable-status"],
    queryFn: () => fableStatus(),
    enabled: !!user,
    staleTime: 30_000,
    retry: false,
  });

  const owner = !!me?.isOwner;
  // Normal credit stays Premium-and-Ultra; Fable credit is Ultra-only
  // (Ultra plan, or staff) — Premium alone no longer qualifies. The
  // server status is the source of truth (premium.isUltra); the
  // subscription row and the resolved identity are the fallback.
  const premiumAccess = isPremium || !!premium?.isPremium || owner;
  const ultra =
    !!premium?.isUltra ||
    subscription?.plan === "ultra" ||
    me?.identity?.plan === "ultra" ||
    !!me?.identity?.tick ||
    owner;
  const keyConfigured = !!fable?.keyConfigured;
  const busy = subLoading || loading;

  const pack = CREDIT_PACKS[packIdFor(kind, level)];
  const buying = loading && pending === pack.id;

  // Why Buy is (or is not) available for the selected type, in plain words.
  let gateNote: string | null = null;
  let canBuy = true;
  if (!user) {
    canBuy = false;
    gateNote = "Sign in to buy credits.";
  } else if (kind === "fable" && !ultra) {
    canBuy = false;
    gateNote = "Fable credit is only for Ultra users.";
  } else if (kind === "fable" && !keyConfigured) {
    canBuy = false;
    gateNote = "Fable isn't available right now — the Fable key isn't set up yet.";
  } else if (kind === "normal" && !premiumAccess) {
    canBuy = false;
    gateNote = "Normal credit is for Premium and Ultra users — upgrade to Premium to buy credits.";
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-sm font-semibold text-foreground">Buy credits</p>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">
        Choose a type and an amount. The price is shown before you pay — nothing is
        charged until you confirm in checkout.
      </p>

      {/* Type switch — always switchable; Buy is what the gates control. */}
      <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label="Credit type">
        <button
          type="button"
          onClick={() => setKind("normal")}
          aria-pressed={kind === "normal"}
          className={`rounded-xl border px-3 py-2.5 text-left transition ${
            kind === "normal"
              ? "border-primary bg-primary/10"
              : "border-border bg-background hover:border-primary/40"
          }`}
        >
          <span className="block text-sm font-semibold text-foreground">Normal credit</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Build credits · Premium &amp; Ultra
          </span>
        </button>
        <button
          type="button"
          onClick={() => setKind("fable")}
          aria-pressed={kind === "fable"}
          className={`rounded-xl border px-3 py-2.5 text-left transition ${
            kind === "fable"
              ? "border-primary bg-primary/10"
              : "border-border bg-background hover:border-primary/40"
          }`}
        >
          <span className="block text-sm font-semibold text-foreground">
            Fable credit <span className="text-[10px] font-bold uppercase tracking-wide text-primary">Ultra only</span>
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            $1 of Fable use per credit · Ultra only
          </span>
        </button>
      </div>

      {/* Amount levels — Level 1 is the highest amount, Level 3 (2) is the default. */}
      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Credit amount">
        {CREDIT_LEVELS.map((l) => (
          <button
            key={l.level}
            type="button"
            onClick={() => setLevel(l.level)}
            aria-pressed={level === l.level}
            className={`rounded-xl border px-2 py-2.5 text-center transition ${
              level === l.level
                ? "border-primary bg-primary/10"
                : "border-border bg-background hover:border-primary/40"
            }`}
          >
            <span className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Level {l.level}
            </span>
            <span className="mt-0.5 block text-base font-bold text-foreground">
              {l.credits} credits
            </span>
          </button>
        ))}
      </div>

      {/* Selected pack: what it is, what it costs. */}
      <div className="mt-4 flex items-start justify-between gap-3">
        <p className="text-sm text-foreground">{pack.blurb}</p>
        <p className="shrink-0 text-lg font-bold text-foreground">{packPriceLabel(pack)}</p>
      </div>

      {kind === "fable" && ultra && fable && (
        <p className="mt-2 text-xs text-muted-foreground">
          Fable used this month: ${fable.spentUsd.toFixed(2)} of ${fable.limitUsd.toFixed(2)}
          {fable.purchasedUsd > 0 ? ` (includes $${fable.purchasedUsd.toFixed(2)} bought)` : ""}.
          Buying adds to this month&rsquo;s allowance and never expires.
        </p>
      )}
      {kind === "normal" && (
        <p className="mt-2 text-xs text-muted-foreground">
          Topped-up build credits never expire and are never taken away by the monthly refresh.
        </p>
      )}

      {gateNote && <p className="mt-3 text-xs leading-5 text-muted-foreground">{gateNote}</p>}

      <button
        type="button"
        disabled={!canBuy || busy}
        onClick={() => startCheckout(pack.id)}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-60"
      >
        {buying ? (
          <>
            <Spinner className="h-4 w-4 animate-spin" /> Redirecting to payment…
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4" /> Buy {pack.label} for {packPriceLabel(pack)}
          </>
        )}
      </button>
    </div>
  );
}
