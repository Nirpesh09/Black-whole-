import { useEffect, useState } from "react";
import { ChevronDown, Lock, Plug, Sparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { useSubscription } from "@/hooks/useSubscription";
import { useMe } from "@/hooks/use-me";
import { WARP_MODELS, DEFAULT_MODEL_ID, findModel, canUseModel } from "@/lib/ai-models";
import { listProviderConnections } from "@/lib/provider-connections.functions";
import { providerDef } from "@/lib/providers.catalog";
import { ProviderModal } from "./ProviderModal";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export const MODEL_STORAGE_KEY = "warp:model";
export const CONNECT_OWN_MODEL_ID = "connect-own";

/** Remembers the chosen build mode between sessions. */
export function useModelChoice() {
  const [modelId, setModelId] = useState<string>(DEFAULT_MODEL_ID);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem(MODEL_STORAGE_KEY) : null;
    // `connection:<id>:<model>` ids are BYOK selections and pass through as-is.
    if (saved) setModelId(saved.startsWith("connection:") ? saved : findModel(saved).id);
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

/**
 * Power / Max switch plus the user's own connected provider models.
 * Max is Pro-only; BYOK models are always allowed because the user pays the
 * provider directly.
 *
 * Rendered through a Radix Popover (portal + built-in collision detection)
 * instead of a manually absolute-positioned div — the composer wraps its
 * children in an `overflow-hidden` group, which used to clip this dropdown
 * on small/mobile screens. The portal escapes that clipping and Radix keeps
 * the panel fully on-screen no matter where the trigger sits.
 */
export function ModelPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const { user } = useAuth();
  const { isPro } = useSubscription();
  const { data: me } = useMe(!!user);
  const [open, setOpen] = useState(false);
  const [providersOpen, setProvidersOpen] = useState(false);
  const list = useServerFn(listProviderConnections);

  const { data: connections = [] } = useQuery({
    queryKey: ["provider-connections"],
    queryFn: () => list(),
    enabled: !!user,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!user || isPro || me?.isOwner) return;
    if (value.startsWith("connection:")) return;
    const firstConnection = connections.find((connection) => ((connection.available_models as string[] | null) ?? []).length > 0);
    const firstModel = (firstConnection?.available_models as string[] | null)?.[0];
    onChange(firstConnection && firstModel ? `connection:${firstConnection.id}:${firstModel}` : CONNECT_OWN_MODEL_ID);
  }, [connections, isPro, me?.isOwner, onChange, user, value]);

  const byok = value.startsWith("connection:");
  const byokModel = byok ? value.split(":").slice(2).join(":") : null;
  const activeLabel = value === CONNECT_OWN_MODEL_ID ? "Connect your own" : byok ? byokModel : findModel(value).label;

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex h-9 max-w-[220px] shrink-0 items-center gap-1.5 rounded-lg border border-border/70 bg-muted/50 px-3 text-xs font-semibold text-foreground"
          >
            {value === CONNECT_OWN_MODEL_ID ? <Plug className="h-3.5 w-3.5 text-primary" /> : <Sparkles className="h-3.5 w-3.5 text-primary" />}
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
            Warp modes
          </p>
          {(isPro || me?.isOwner) && WARP_MODELS.map((m) => {
            const allowed = canUseModel(m.id, { isPro: isPro || !!me?.isOwner });
            return (
              <button
                key={m.id}
                type="button"
                disabled={!allowed}
                onClick={() => {
                  if (!allowed) return;
                  onChange(m.id);
                  setOpen(false);
                }}
                aria-disabled={!allowed}
                className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                  value === m.id ? "bg-primary/10" : "hover:bg-muted"
                } ${allowed ? "" : "cursor-not-allowed opacity-60"}`}
              >
                {!allowed && <Lock className="mt-0.5 h-3 w-3" />}
                <span className="min-w-0">
                  <span className="block font-semibold">{m.label}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {m.hint}
                  </span>
                </span>
              </button>
            );
          })}

          {connections.map((c) => {
            const models = ((c.available_models as string[] | null) ?? []).slice(0, 40);
            if (!models.length) return null;
            return (
              <div key={c.id}>
                <p className="mt-1 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {providerDef(c.provider)?.name ?? c.provider} · your key
                </p>
                {models.map((m) => {
                  const id = `connection:${c.id}:${m}`;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onChange(id);
                        setOpen(false);
                      }}
                      className={`block w-full truncate rounded-lg px-2 py-1.5 text-left font-mono text-[11px] transition ${
                        value === id ? "bg-primary/10" : "hover:bg-muted"
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            );
          })}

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
    </>
  );
}
