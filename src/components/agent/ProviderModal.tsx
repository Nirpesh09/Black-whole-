import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ExternalLink, Loader2, Plus, Trash2, X } from "lucide-react";
import {
  listProviderConnections,
  connectProvider,
  disconnectProvider,
  refreshProviderUsage,
} from "@/lib/provider-connections.functions";
import { startCodexLogin } from "@/lib/codex-login.functions";
import { PROVIDERS, providerDef } from "@/lib/providers.catalog";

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
  const codex = useServerFn(startCodexLogin);

  const [providerId, setProviderId] = useState("openai");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const { data: connections = [] } = useQuery({
    queryKey: ["provider-connections"],
    queryFn: () => list(),
    enabled: open,
  });

  const def = providerDef(providerId);

  if (!open) return null;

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
          apiFormat: providerId === "custom" ? "custom" : undefined,
        },
      })) as { ok: boolean; error?: string; models?: number };
      if (!res.ok) setError(res.error ?? "Verification failed");
      else {
        setOk(`Verified — ${res.models} models available`);
        setApiKey("");
        qc.invalidateQueries({ queryKey: ["provider-connections"] });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/20 p-4 backdrop-blur-sm">
      <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-2xl">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold">Model providers</h2>
            <p className="text-xs text-muted-foreground">
              Connect your own keys. Keys are encrypted and never shown again.
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>

        {connections.length > 0 && (
          <ul className="mb-5 space-y-2">
            {connections.map((c) => (
              <li
                key={c.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-background p-3"
              >
                <Check className="h-4 w-4 shrink-0 text-emerald-500" />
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
                    await usage({ data: { id: c.id } });
                    qc.invalidateQueries({ queryKey: ["provider-connections"] });
                  }}
                >
                  Usage
                </button>
                <button
                  aria-label="Disconnect"
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                  onClick={async () => {
                    await remove({ data: { id: c.id } });
                    qc.invalidateQueries({ queryKey: ["provider-connections"] });
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="grid grid-cols-3 gap-2">
          {PROVIDERS.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                setProviderId(p.id);
                setError(null);
                setOk(null);
              }}
              className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                providerId === p.id
                  ? "border-primary bg-primary/5 text-foreground"
                  : "border-border text-muted-foreground hover:bg-muted"
              }`}
            >
              {p.name}
            </button>
          ))}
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
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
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
                  const res = (await codex()) as {
                    ok: boolean;
                    error?: string;
                    verification_uri_complete?: string;
                  };
                  if (!res.ok) setError(res.error ?? "Sign in with ChatGPT failed");
                  else if (res.verification_uri_complete)
                    window.open(res.verification_uri_complete, "_blank", "noopener");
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
