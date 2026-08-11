import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Lock, Sparkles } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { useSubscription } from "@/hooks/useSubscription";
import { WARP_MODELS, DEFAULT_MODEL_ID, findModel, canUseModel } from "@/lib/ai-models";

export const MODEL_STORAGE_KEY = "warp:model";

/** Remembers the chosen model between sessions, falling back to the default. */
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

export function ModelPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const { isPro } = useSubscription();
  const active = findModel(value);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Choose AI model"
        aria-expanded={open}
        className="flex h-9 items-center gap-1.5 rounded-lg border border-border/70 bg-muted/50 px-2.5 text-xs font-medium text-foreground transition hover:bg-muted"
      >
        <Sparkles className="h-3.5 w-3.5 text-primary" />
        <span className="max-w-[110px] truncate">{active.label}</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute bottom-11 left-0 z-30 w-72 overflow-hidden rounded-xl border border-border bg-popover shadow-lg">
          <p className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Choose a model
          </p>
          <div className="max-h-[28rem] overflow-y-auto pb-1">
            {WARP_MODELS.map((m) => {
              const allowed = canUseModel(m.id, { isPro, email: user?.email });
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
                  className={`flex w-full items-start gap-2.5 px-3 py-2 text-left transition ${
                    allowed ? "hover:bg-muted" : "cursor-not-allowed opacity-60"
                  }`}
                >
                  <span className="mt-0.5 shrink-0">
                    {!allowed ? (
                      <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                    ) : m.id === value ? (
                      <Check className="h-3.5 w-3.5 text-primary" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium">{m.label}</span>
                      {m.locked && (
                        <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-primary">
                          Pro
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {m.vendor} · {m.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {!isPro && (
            <div className="border-t border-border/70 px-3 py-2">
              <Link
                to="/pricing"
                className="text-[11px] font-medium text-primary hover:underline"
                onClick={() => setOpen(false)}
              >
                Upgrade to Pro to unlock every model →
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
