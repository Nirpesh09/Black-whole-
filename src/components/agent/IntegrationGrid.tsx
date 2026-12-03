/**
 * IntegrationGrid — the shared catalog UI.
 *
 * Renders the full Black Whole integration catalog (Lovable-style: every
 * third-party service the agent can work with) with brand logos, one-click
 * GitHub OAuth, API-key connect dialogs, connected badges and disconnect.
 * Used by the Connectors page (variant="full") and the dashboard profile
 * Connections section (variant="compact").
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, ExternalLink, KeyRound, PlugZap } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import {
  INTEGRATIONS,
  INTEGRATION_CATEGORIES,
  integrationById,
  integrationLogoUrl,
  type IntegrationDef,
} from "@/lib/integration-catalog";
import { getAgentConnections, type ConnectionSnapshot } from "@/lib/agent-connectors.functions";
import {
  disconnectIntegration,
  saveIntegrationKey,
} from "@/lib/integration-keys.functions";
import { beginGithubOAuth, disconnectGithub } from "@/lib/github.functions";

/** Brand logo with graceful letter-monogram fallback (CDN may miss a slug). */
function BrandLogo({ def, size = 20 }: { def: IntegrationDef; size?: number }) {
  const [failed, setFailed] = useState(false);
  const url = integrationLogoUrl(def);
  if (!url || failed) {
    return (
      <span
        className="flex shrink-0 items-center justify-center rounded-md font-bold text-foreground"
        style={{
          width: size,
          height: size,
          fontSize: size * 0.55,
          background: `#${def.color}`,
        }}
      >
        {def.name.charAt(0)}
      </span>
    );
  }
  return (
    <img
      src={url}
      alt={`${def.name} logo`}
      width={size}
      height={size}
      onError={() => setFailed(true)}
      className="shrink-0 rounded-[3px] object-contain"
    />
  );
}

function isConnected(def: IntegrationDef, snap: ConnectionSnapshot | null): boolean {
  if (!snap) return false;
  if (def.id === "github") return snap.github.connected;
  if (def.id === "stripe") return snap.stripe;
  if (def.id === "notion") return snap.notion;
  if (def.id === "linear") return snap.linear;
  return !!snap.integrations?.[def.id];
}

function IntegrationCard({
  def,
  snap,
  compact,
  onConnected,
  onDisconnected,
}: {
  def: IntegrationDef;
  snap: ConnectionSnapshot | null;
  compact: boolean;
  onConnected: () => void;
  onDisconnected: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState("");
  const [label, setLabel] = useState("");
  const connected = isConnected(def, snap);

  const saveFn = useServerFn(saveIntegrationKey);
  const disconnectKeyFn = useServerFn(disconnectIntegration);
  const beginOauthFn = useServerFn(beginGithubOAuth);
  const ghDisconnectFn = useServerFn(disconnectGithub);

  const doSave = useCallback(async () => {
    if (!key.trim() || key.trim().length < 8) {
      toast.error("Paste the key first.");
      return;
    }
    setBusy(true);
    try {
      const res = await saveFn({
        data: { provider: def.id, key: key.trim(), label: label.trim() || undefined },
      });
      if (res.ok) {
        toast.success(`${def.name} connected`);
        setKey("");
        setLabel("");
        setOpen(false);
        onConnected();
      } else {
        toast.error(res.error ?? "Could not connect.");
      }
    } catch {
      toast.error("Could not connect. Try again.");
    } finally {
      setBusy(false);
    }
  }, [def.id, def.name, key, label, onConnected, saveFn]);

  const doDisconnect = useCallback(async () => {
    setBusy(true);
    try {
      if (def.id === "github") {
        await ghDisconnectFn();
      } else if (def.kind === "api_key") {
        await disconnectKeyFn({ data: { provider: def.id } });
      }
      toast.success(`${def.name} disconnected`);
      onDisconnected();
    } catch {
      toast.error("Could not disconnect. Try again.");
    } finally {
      setBusy(false);
    }
  }, [def.id, def.kind, def.name, onDisconnected, ghDisconnectFn, disconnectKeyFn]);

  const doGithubOauth = useCallback(async () => {
    setBusy(true);
    try {
      const res = await beginOauthFn();
      if (res?.url) window.location.href = res.url;
      else setBusy(false);
    } catch {
      toast.error("Could not start the connection.");
      setBusy(false);
    }
  }, [beginOauthFn]);

  return (
    <div
      className={
        "rounded-xl border bg-white p-3 transition " +
        (connected ? "border-emerald-200" : "border-slate-200 hover:border-slate-300")
      }
    >
      <div className="flex items-center gap-2.5">
        <BrandLogo def={def} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-slate-800">{def.name}</p>
          {!compact && (
            <p className="truncate text-[11.5px] text-slate-500">{def.desc}</p>
          )}
        </div>
        {connected ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-600">
            <Check className="h-3 w-3" /> Connected
          </span>
        ) : def.kind === "oauth_live" ? (
          <button
            type="button"
            onClick={doGithubOauth}
            disabled={busy}
            className="shrink-0 rounded-lg bg-[#6366F1] px-2.5 py-1.5 text-[11.5px] font-semibold text-foreground transition hover:opacity-90 disabled:opacity-60"
          >
            {busy ? <Spinner className="h-3.5 w-3.5 animate-spin" /> : "Connect"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="shrink-0 rounded-lg bg-[#6366F1] px-2.5 py-1.5 text-[11.5px] font-semibold text-foreground transition hover:opacity-90"
          >
            <span className="inline-flex items-center gap-1">
              <KeyRound className="h-3 w-3" /> Connect
            </span>
          </button>
        )}
      </div>

      {connected && (
        <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
          <p className="truncate text-[11px] text-slate-400">
            {def.id === "github" && snap?.github.username ? `@${snap.github.username}` : "Ready for the agent to use"}
          </p>
          <button
            type="button"
            onClick={doDisconnect}
            disabled={busy}
            className="shrink-0 text-[11px] font-medium text-slate-400 transition hover:text-red-500"
          >
            {busy ? "…" : "Disconnect"}
          </button>
        </div>
      )}

      {open && !connected && def.kind === "api_key" && (
        <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5">
          {def.keyHint && <p className="text-[11px] leading-4 text-slate-500">{def.keyHint}</p>}
          <input
            value={key}
            onChange={(e) => setKey(e.target.value)}
            type="password"
            autoComplete="off"
            placeholder="Paste your key"
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12px] outline-none focus:border-[#6366F1]"
          />
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (optional, e.g. which account)"
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12px] outline-none focus:border-[#6366F1]"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={doSave}
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg bg-[#6366F1] px-2.5 py-1.5 text-[11.5px] font-semibold text-foreground transition hover:opacity-90 disabled:opacity-60"
            >
              {busy ? <Spinner className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
              Save & connect
            </button>
            {def.keyUrl && (
              <a
                href={def.keyUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6366F1] hover:underline"
              >
                Get a key <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <span className="ml-auto text-[10.5px] text-slate-400">Encrypted before storage</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function IntegrationGrid({ variant = "full" }: { variant?: "full" | "compact" }) {
  const [snap, setSnap] = useState<ConnectionSnapshot | null>(null);
  const [reload, setReload] = useState(0);
  const refresh = useCallback(() => setReload((n) => n + 1), []);

  const statusFn = useServerFn(getAgentConnections);
  useEffect(() => {
    let alive = true;
    statusFn()
      .then((s) => {
        if (alive) setSnap(s);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [reload, statusFn]);

  const list = useMemo(() => {
    if (variant !== "compact") return INTEGRATIONS;
    // Profile compact view: connected first, then popular picks.
    const connectedFirst = INTEGRATIONS.filter((i) => isConnected(i, snap));
    const popular = ["stripe", "figma", "resend", "slack", "supabase", "github"];
    const rest = popular
      .map((id) => integrationById(id))
      .filter((i): i is IntegrationDef => !!i && !isConnected(i, snap));
    return [...connectedFirst, ...rest];
  }, [variant, snap]);

  if (variant === "compact") {
    return (
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {list.map((def) => (
          <IntegrationCard
            key={def.id}
            def={def}
            snap={snap}
            compact
            onConnected={refresh}
            onDisconnected={refresh}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {INTEGRATION_CATEGORIES.map((cat) => {
        const items = list.filter((i) => i.category === cat);
        if (!items.length) return null;
        return (
          <section key={cat}>
            <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-slate-400">
              {cat}
            </h3>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {items.map((def) => (
                <IntegrationCard
                  key={def.id}
                  def={def}
                  snap={snap}
                  compact={false}
                  onConnected={refresh}
                  onDisconnected={refresh}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
