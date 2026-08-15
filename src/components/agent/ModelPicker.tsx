import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useSubscription } from "@/hooks/useSubscription";
import { WARP_MODELS, DEFAULT_MODEL_ID, findModel, canUseModel } from "@/lib/ai-models";

export const MODEL_STORAGE_KEY = "warp:model";

/** Remembers the chosen build mode between sessions. */
export function useModelChoice() {
  const [modelId, setModelId] = useState<string>(DEFAULT_MODEL_ID);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem(MODEL_STORAGE_KEY) : null;
    if (saved) setModelId(findModel(saved).id);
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

/** Power / Max switch. Max is locked for free accounts. */
export function ModelPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const { user } = useAuth();
  const { isPro } = useSubscription();

  return (
    <div
      role="group"
      aria-label="Build mode"
      className="flex h-9 shrink-0 items-center rounded-lg border border-border/70 bg-muted/50 p-0.5"
    >
      {WARP_MODELS.map((m) => {
        const allowed = canUseModel(m.id, { isPro, email: user?.email });
        const active = m.id === value;
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={active}
            title={allowed ? `${m.label} — ${m.hint}` : `${m.label} is available on Pro`}
            onClick={() => allowed && onChange(m.id)}
            className={`relative flex h-8 items-center gap-1 overflow-hidden rounded-md px-3 text-xs font-semibold transition ${
              active
                ? "bg-background text-foreground shadow-sm"
                : allowed
                  ? "text-muted-foreground hover:text-foreground"
                  : "cursor-not-allowed text-muted-foreground/60"
            }`}
          >
            {!allowed && <Lock className="h-3 w-3" />}
            <span className="relative z-10">{m.label}</span>
            {active && (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "linear-gradient(100deg, transparent 30%, hsl(var(--primary) / 0.28) 50%, transparent 70%)",
                  backgroundSize: "220% 100%",
                  animation: "warp-shimmer 2.4s linear infinite",
                }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
