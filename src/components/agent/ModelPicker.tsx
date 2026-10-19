import { useEffect, useState } from "react";
import { Check, ChevronDown, Crown, Lock, Plug, Sparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { useSubscription } from "@/hooks/useSubscription";
import { useMe } from "@/hooks/use-me";
import { WARP_MODELS, DEFAULT_MODEL_ID, findModel, canUseModel, ASHNA_MODELS, isAshnaModel, findAshnaModel } from "@/lib/ai-models";
import { listProviderConnections } from "@/lib/provider-connections.functions";
import { getPremiumStatus } from "@/lib/premium.functions";
import { providerDef } from "@/lib/providers.catalog";
import { providerLogo } from "@/lib/provider-logos";
import { ProviderModal } from "./ProviderModal";
import { PremiumModal, type PremiumReason } from "@/components/premium/PremiumModal";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export const MODEL_STORAGE_KEY = "warp:model";
export const CONNECT_OWN_MODEL_ID = "connect-own";

/** Remembers the chosen build mode between sessions. */
export function useModelChoice() {
  const [modelId, setModelId] = useState<string>(DEFAULT_MODEL_ID);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem(MODEL_STORAGE_KEY) : null;
    // `connection:<id>:<model>` ids are BYOK selections and `ashna/<model>` ids
    // are platform Ashna selections — both pass through as-is.
    if (saved) setModelId(saved.startsWith("connection:") || isAshnaModel(saved) ? saved : findModel(saved).id);
  }, []);

  const choose = (id: string) => {
    setModelId(id);
    try {
      localStorage.setItem(MODEL_STORAGE_KEY, id);
    } catch {
      /* private mode — the choice just won't persist */
    }
  };

  return { modelId, choose };
}

/** Live Ultra allowance for the signed-in user. */
export function usePremiumStatus(enabled = true) {
  const status = useServerFn(getPremiumStatus);
  return useQuery({
    queryKey: ["premium-status"],
    queryFn: () => status(),
    enabled,
    staleTime: 30_000,
  });
}

/**
 * Power / Max / Ultra switch plus the user's own connected provider models.
 * Power and Max are Pro-only, Ultra is Premium-only and spends one Ultra run
 * per build; BYOK models are always allowed because the user pays the
 * provider directly.
 */
export function ModelPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const { user } = useAuth();
  const { isPro, isPremium, loading: subLoading } = useSubscription();
  const { data: me } = useMe(!!user);
  const [open, setOpen] = useState(false);
  const [providersOpen, setProvidersOpen] = useState(false);
  const [premiumReason, setPremiumReason] = useState<PremiumReason | null>(null);
  const list = useServerFn(listProviderConnections);
  const { data: premium } = usePremiumStatus(!!user);

  const owner = !!me?.isOwner;
  const premiumAccess = isPremium || !!premium?.isPremium || owner;
  const ultraLeft = premium?.ultraBalance ?? 0;

  const { data: connections = [] } = useQuery({
    queryKey: ["provider-connections"],
    queryFn: () => list(),
    enabled: !!user,
    staleTime: 60_000,
  });

  useEffect(() => {
    // Wait until the subscription actually resolved. It loads async and
    // starts as `false`, so running earlier forced "Connect your own" onto
    // Pro/Premium accounts during the gap — and because `choose` persists to
    // localStorage, the account stayed bricked on the blocked BYOK
    // placeholder ("before building on the free plan") forever after.
    if (!user || subLoading) return;
    if (isPro || owner) {
      // Self-heal accounts the pre-fix race already wrote "connect-own" into.
      // That placeholder can never run a build, so a Pro user stuck on it is
      // a bug, not a choice.
      if (value === CONNECT_OWN_MODEL_ID) onChange(DEFAULT_MODEL_ID);
      return;
    }
    if (value.startsWith("connection:")) return;
    const firstConnection = connections.find((connection) => ((connection.available_models as string[] | null) ?? []).length > 0);
    const firstModel = (firstConnection?.available_models as string[] | null)?.[0];
    onChange(firstConnection && firstModel ? `connection:${firstConnection.id}:${firstModel}` : CONNECT_OWN_MODEL_ID);
  }, [connections, isPro, owner, onChange, user, value, subLoading]);

  const byok = value.startsWith("connection:");
  const byokModel = byok ? value.split(":").slice(2).join(":") : null;
  const activeConnection = byok ? connections.find((c) => c.id === value.split(":")[1]) : null;
  const activeLogo = providerLogo(activeConnection?.provider ?? "");
  const activeLabel = value === CONNECT_OWN_MODEL_ID ? "Connect your own" : byok ? byokModel : isAshnaModel(value) ? (findAshnaModel(value)?.label ?? value) : findModel(value).label;

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex h-9 max-w-[220px] shrink-0 items-center gap-1.5 rounded-lg border border-border/70 bg-muted/50 px-3 text-xs font-semibold text-foreground"
          >
            {value === CONNECT_OWN_MODEL_ID ? (
              <Plug className="h-3.5 w-3.5 text-primary" />
            ) : activeLogo ? (
              <img src={activeLogo} alt="" className="h-3.5 w-3.5 shrink-0 object-contain" />
            ) : value.startsWith("ultra") ? (
              <Crown className="h-3.5 w-3.5 text-primary" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-primary" />
            )}
            <span className="truncate">{activeLabel}</span>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          </button>
        </PopoverTrigger>

        <PopoverContent
          align="start"
          side="top"
          sideOffset={8}
          collisionPadding={12}
          avoidCollisions
          className="z-50 max-h-[60vh] w-72 overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-xl"
        >
          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Black Whole modes
          </p>
          {(isPro || owner) &&
            WARP_MODELS.map((m, index) => {
              const allowed = canUseModel(m.id, { isPro: isPro || owner, isOwner: owner, isPremium: premiumAccess });
              return (
                <div key={m.id} className={m.premium && index === 2 ? "mt-1 border-t border-border/60 pt-1" : ""}>
                <button
                  type="button"
                  onClick={() => {
                    if (!allowed) {
                      setPremiumReason("plan");
                      setOpen(false);
                      return;
                    }
                    if (m.premium && !owner && ultraLeft <= 0) {
                      setPremiumReason("credits");
                      setOpen(false);
                      return;
                    }
                    onChange(m.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                    value === m.id ? "bg-primary/10" : "hover:bg-muted"
                  }`}
                >
                  {m.premium ? (
                    <Crown className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
                  ) : !allowed ? (
                    <Lock className="mt-0.5 h-3 w-3 shrink-0" />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 font-semibold">
                      {m.label}
                      {m.premium && (
                         <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-primary">
                           {m.id === "ultra" ? "Auto" : "Astra"}
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">{m.hint}</span>
                    {m.premium && (
                      <span className="mt-0.5 block text-[10px] text-muted-foreground">
                        {allowed
                          ? `${ultraLeft} Ultra run${ultraLeft === 1 ? "" : "s"} left this month`
                          : "Included with Premium — $14/mo"}
                      </span>
                    )}
                  </span>
                </button>
                </div>
              );
            })}

          {(isPro || owner) && (
            <>
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Ashna AI · pro models
              </p>
              {ASHNA_MODELS.map((m) => {
                const allowed = canUseModel(m.id, { isPro: isPro || owner, isOwner: owner, isPremium: premiumAccess });
                const selected = value === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (!allowed) {
                        setPremiumReason("plan");
                        setOpen(false);
                        return;
                      }
                      onChange(m.id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                      selected ? "bg-primary/10" : "hover:bg-muted"
                    }`}
                  >
                    {!allowed ? (
                      <Lock className="mt-0.5 h-3 w-3 shrink-0" />
                    ) : null}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 font-semibold">
                        {m.label}
                        {selected && <Check className="h-3 w-3 shrink-0 text-primary" />}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">{m.hint}</span>
                    </span>
                  </button>
                );
              })}
            </>
          )}

          {value.startsWith("ultra") && (
            <p className="mx-1 mt-1 rounded-lg bg-amber-500/10 px-2 py-1.5 text-[10px] leading-snug text-amber-600 dark:text-amber-400">
              Heads up: Ultra consumes noticeably more credits per build than Power or Max.
            </p>
          )}

          {connections.map((c) => {
            const models = ((c.available_models as string[] | null) ?? []).slice(0, 40);
            if (!models.length) return null;
            const logo = providerLogo(c.provider);
            return (
              <div key={c.id}>
                <p className="mt-1 flex items-center gap-1.5 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {logo && (
                    <img src={logo} alt="" className="h-3.5 w-3.5 shrink-0 object-contain" />
                  )}
                  {providerDef(c.provider)?.name ?? c.provider} · your key
                </p>
                {models.map((m) => {
                  const id = `connection:${c.id}:${m}`;
                  const selected = value === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onChange(id);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left transition ${
                        selected ? "bg-primary/10" : "hover:bg-muted"
                      }`}
                    >
                      {logo && (
                        <img src={logo} alt="" className="h-3.5 w-3.5 shrink-0 object-contain" />
                      )}
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px]">{m}</span>
                      {selected && <Check className="h-3 w-3 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </div>
            );
          })}

          {!premiumAccess && (
            <button
              type="button"
              onClick={() => {
                setPremiumReason("plan");
                setOpen(false);
              }}
              className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-border/60 px-2 py-2 text-xs font-medium text-primary hover:bg-primary/10"
            >
              <Crown className="h-3.5 w-3.5" /> Unlock Ultra — $14/mo
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setProvidersOpen(true);
              setOpen(false);
            }}
            className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-border/60 px-2 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Plug className="h-3.5 w-3.5" /> Connect a provider… (free)
          </button>
        </PopoverContent>
      </Popover>

      <ProviderModal open={providersOpen} onClose={() => setProvidersOpen(false)} />
      <PremiumModal
        open={premiumReason !== null}
        reason={premiumReason ?? "plan"}
        onClose={() => setPremiumReason(null)}
      />
    </>
  );
}
