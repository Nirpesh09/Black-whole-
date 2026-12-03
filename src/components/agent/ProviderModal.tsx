import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, ExternalLink, Gift, Plus, Search, Trash2, X } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import {
  listProviderConnections,
  connectProvider,
  disconnectProvider,
  refreshProviderUsage,
  refreshProviderModels,
} from "@/lib/provider-connections.functions";
import { PROVIDER_LOGOS, providerLogo } from "@/lib/provider-logos";
import { startCodexLogin } from "@/lib/codex-login.functions";
import { PROVIDERS, providerDef } from "@/lib/providers.catalog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** The 4 shortcuts surfaced by the "Free API" quick picker, in this order. */
const FREE_API_QUICK_IDS = ["google", "groq", "openrouter", "custom"] as const;

/**
 * Provider popup — connect your own API keys.
 *
 * Every "Connected" badge here is backed by a REAL authenticated request to the
 * provider; a key that fails verification is never stored.
 */
export function ProviderModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const list = useServerFn(listProviderConnections);
  const connect = useServerFn(connectProvider);
  const remove = useServerFn(disconnectProvider);
  const usage = useServerFn(refreshProviderUsage);
  const syncModels = useServerFn(refreshProviderModels);
  const codex = useServerFn(startCodexLogin);

  const [providerId, setProviderId] = useState("openai");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [modelId, setModelId] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [freeApiOpen, setFreeApiOpen] = useState(false);
  const [query, setQuery] = useState("");

  const { data: connections = [] } = useQuery({
    queryKey: ["provider-connections"],
    queryFn: () => list(),
    enabled: open,
  });

  const def = providerDef(providerId);

  if (!open) return null;

  function pickQuick(id: string) {
    setProviderId(id);
    setError(null);
    setOk(null);
    setFreeApiOpen(false);
    const quickDef = providerDef(id);
    if (quickDef?.getKeyUrl) {
      window.open(quickDef.getKeyUrl, "_blank", "noopener");
    }
  }

  async function submit() {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const res = (await connect({
        data: {
          provider: providerId,
          apiKey: apiKey.trim(),
          label: label.trim() || null,
          baseUrl: baseUrl.trim() || null,
          modelId: providerId === "custom" ? modelId.trim() || null : null,
          apiFormat: providerId === "custom" ? "custom" : undefined,
        },
      })) as { ok: boolean; error?: string; models?: number };
      if (!res.ok) {
        const message = res.error ?? "Verification failed";
        setError(message);
        toast.error(`Couldn't connect ${def?.name ?? providerId}: ${message}`);
      } else {
        setOk(`Verified — ${res.models} models available`);
        toast.success(`${def?.name ?? providerId} connected`);
        setApiKey("");
        qc.invalidateQueries({ queryKey: ["provider-connections"] });
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      toast.error(`Couldn't connect ${def?.name ?? providerId}: ${message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4 backdrop-blur-md">
      <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Model providers</h2>
            <p className="text-xs text-muted-foreground">
              Connect your own keys. Keys are encrypted and never shown again.
            </p>
          </div>
          <div className="flex items-center gap-1">
            <Popover open={freeApiOpen} onOpenChange={setFreeApiOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                  title="Get a free API key"
                >
                  <Gift className="h-3.5 w-3.5" /> Free API
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 p-2">
                <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Pick where to get a free key
                </p>
                <div className="space-y-1">
                  {FREE_API_QUICK_IDS.map((id) => {
                    const qd = providerDef(id);
                    if (!qd) return null;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => pickQuick(id)}
                        className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm hover:bg-muted"
                      >
                        <span>{qd.name}</span>
                        {qd.getKeyUrl ? (
                          <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                        ) : (
                          <span className="text-[10px] text-muted-foreground">manual</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
            <button onClick={onClose} aria-label="Close" className="rounded-md p-1 hover:bg-muted">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {connections.length > 0 && (
          <ul className="mb-5 space-y-2">
            {connections.map((c) => (
              <li
                key={c.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-background p-3"
              >
                {(() => {
                  const logo = providerLogo(c.provider);
                  return logo ? (
                    <img src={logo} alt="" className="h-5 w-5 shrink-0 object-contain" />
                  ) : (
                    <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                  );
                })()}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {providerDef(c.provider)?.name ?? c.provider}
                    {c.label ? ` · ${c.label}` : ""}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {c.key_hint} · {(c.available_models as string[] | null)?.length ?? 0} models
                    {c.usage && typeof c.usage === "object" && "label" in (c.usage as object)
                      ? ` · ${(c.usage as { label: string }).label}`
                      : ""}
                  </p>
                </div>
                <button
                  className="rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted"
                  onClick={async () => {
                    try {
                      const res = (await syncModels({ data: { id: c.id } })) as {
                        ok: boolean;
                        models?: number;
                        error?: string;
                      };
                      if (res.ok) {
                        toast.success(`Model list refreshed — ${res.models} available`);
                      } else {
                        toast.error(res.error ?? "Couldn't refresh models");
                      }
                      qc.invalidateQueries({ queryKey: ["provider-connections"] });
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : "Couldn't refresh models");
                    }
                  }}
                >
                  Sync
                </button>
                <button
                  className="rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted"
                  onClick={async () => {
                    try {
                      await usage({ data: { id: c.id } });
                      qc.invalidateQueries({ queryKey: ["provider-connections"] });
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : "Couldn't refresh usage");
                    }
                  }}
                >
                  Usage
                </button>
                <button
                  aria-label="Disconnect"
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                  onClick={async () => {
                    try {
                      await remove({ data: { id: c.id } });
                      qc.invalidateQueries({ queryKey: ["provider-connections"] });
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : "Couldn't disconnect");
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${PROVIDERS.length} providers…`}
            className="w-full rounded-lg border border-border bg-background py-2 pl-8 pr-3 text-sm outline-none focus:border-primary"
          />
        </div>
        <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto pr-1">
          {PROVIDERS.filter((p) => {
            const q = query.trim().toLowerCase();
            if (!q) return true;
            return p.name.toLowerCase().includes(q) || p.id.includes(q);
          }).map((p) => {
            const logo = PROVIDER_LOGOS[p.id];
            return (
              <button
                key={p.id}
                onClick={() => {
                  setProviderId(p.id);
                  setError(null);
                  setOk(null);
                }}
                className={`relative flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                  providerId === p.id
                    ? "border-primary bg-primary/5 text-foreground"
                    : "border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                {logo ? (
                  <img
                    src={logo}
                    alt=""
                    width={16}
                    height={16}
                    className="h-4 w-4 shrink-0 object-contain"
                    style={{ opacity: providerId === p.id ? 1 : 0.85 }}
                  />
                ) : (
                  <div className="h-4 w-4 shrink-0 rounded-sm bg-muted-foreground/20" />
                )}
                <span className="truncate">{p.name}</span>
                {p.freeTier && (
                  <span className="absolute -right-1.5 -top-1.5 rounded-full bg-emerald-500 px-1.5 py-[1px] text-[9px] font-bold leading-tight text-white">
                    free
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-4 space-y-2">
          <input
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={def?.keyPlaceholder ?? "API key"}
            type="password"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
          />
          {(providerId === "custom" || providerId === "openrouter") && (
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={def?.baseUrl ?? "https://your-endpoint/v1"}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            />
          )}
          {providerId === "custom" && (
            <input
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              placeholder="Model ID (e.g. llama-3.1-70b) — required if the endpoint can't list models"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            />
          )}
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (optional)"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
          />
          {def?.help && <p className="text-[11px] text-muted-foreground">{def.help}</p>}

          <div className="flex items-center gap-2">
            <button
              disabled={busy || apiKey.trim().length < 8}
              onClick={submit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {busy ? <Spinner className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Test & connect
            </button>
            {def?.dashboard && (
              <a
                href={def.dashboard}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                Provider dashboard <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {providerId === "openai" && (
              <button
                className="ml-auto text-xs text-muted-foreground underline"
                onClick={async () => {
                  setError(null);
                  try {
                    const res = (await codex()) as {
                      ok: boolean;
                      error?: string;
                      verification_uri_complete?: string;
                    };
                    if (!res.ok) setError(res.error ?? "Sign in with ChatGPT failed");
                    else if (res.verification_uri_complete)
                      window.open(res.verification_uri_complete, "_blank", "noopener");
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Sign in with ChatGPT failed");
                  }
                }}
              >
                Sign in with ChatGPT
              </button>
            )}
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}
          {ok && <p className="text-xs text-emerald-600">{ok}</p>}
        </div>
      </div>
    </div>
  );
}
