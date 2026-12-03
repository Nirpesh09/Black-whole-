import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, ExternalLink, KeyRound, PlugZap, Search } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import {
  INTEGRATIONS,
  INTEGRATION_CATEGORIES,
  integrationLogoUrl,
  type IntegrationDef,
} from "@/lib/integration-catalog";
import { getAgentConnections, type ConnectionSnapshot } from "@/lib/agent-connectors.functions";
import { disconnectIntegration, saveIntegrationKey } from "@/lib/integration-keys.functions";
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
      className="shrink-0 rounded-[3px] bg-white object-contain"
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
  onConnected,
  onDisconnected,
}: {
  def: IntegrationDef;
  snap: ConnectionSnapshot | null;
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
        "rounded-xl border bg-popover p-4 transition-colors " +
        (connected ? "border-foreground/30" : "border-border hover:border-foreground/40")
      }
    >
      <div className="flex items-center gap-3">
        <BrandLogo def={def} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{def.name}</p>
          <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{def.desc}</p>
        </div>
        {connected ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-foreground">
            <Check className="h-3 w-3" /> Connected
          </span>
        ) : def.kind === "oauth_live" ? (
          <button
            type="button"
            onClick={doGithubOauth}
            disabled={busy}
            className="shrink-0 rounded-lg bg-foreground px-3 py-1.5 text-xs font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {busy ? <Spinner className="h-3.5 w-3.5 animate-spin" /> : "Connect"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-foreground px-3 py-1.5 text-xs font-semibold text-black transition-opacity hover:opacity-90"
          >
            <KeyRound className="h-3 w-3" /> Connect
          </button>
        )}
      </div>

      {connected && (
        <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
          <p className="truncate text-xs text-muted-foreground">
            {def.id === "github" && snap?.github.username
              ? `@${snap.github.username}`
              : "Ready for the agent to use"}
          </p>
          <button
            type="button"
            onClick={doDisconnect}
            disabled={busy}
            className="shrink-0 text-xs font-medium text-muted-foreground transition-colors hover:text-red-400 disabled:opacity-50"
          >
            {busy ? "…" : "Disconnect"}
          </button>
        </div>
      )}

      {open && !connected && def.kind === "api_key" && (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          {def.keyHint && <p className="text-xs leading-relaxed text-muted-foreground">{def.keyHint}</p>}
          <input
            value={key}
            onChange={(e) => setKey(e.target.value)}
            type="password"
            autoComplete="off"
            placeholder="Paste your key"
            className="w-full rounded-lg border border-border bg-background/80 px-3 py-2 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-foreground/40"
          />
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (optional, e.g. which account)"
            className="w-full rounded-lg border border-border bg-background/80 px-3 py-2 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-foreground/40"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={doSave}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-foreground px-3 py-1.5 text-xs font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {busy ? <Spinner className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
              Save &amp; connect
            </button>
            {def.keyUrl && (
              <a
                href={def.keyUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:text-foreground hover:underline"
              >
                Get a key <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <span className="ml-auto text-[11px] text-zinc-600">Encrypted before storage</span>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Freebuff-style Integrations view in Black Whole black/white: centred
 * ~900px column, H1 + search that really filters, card grid of exactly the
 * integrations in Black Whole's own catalog (no Google Drive / Gmail /
 * Calendar — those do not exist in the codebase). Each card's button runs the
 * real connect flow: GitHub via one-click OAuth, the rest via an encrypted
 * API-key save; connected cards show their real status and disconnect.
 * Pass `snapshot` to render with known connection state (the route loads it
 * from getAgentConnections); pass null while it loads.
 */
export function IntegrationsView({
  snapshot,
  onRefresh,
}: {
  snapshot: ConnectionSnapshot | null;
  onRefresh: () => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const filtered = useMemo(() => {
    if (!q) return INTEGRATIONS;
    return INTEGRATIONS.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.desc.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q),
    );
  }, [q]);

  const connectedCount = INTEGRATIONS.filter((i) => isConnected(i, snapshot)).length;

  return (
    <div className="mx-auto w-full max-w-[900px] px-6 py-10 sm:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">Integrations</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Connect the services your agent can work with.{" "}
        {snapshot
          ? `${connectedCount} of ${INTEGRATIONS.length} connected.`
          : "Checking what's connected…"}
      </p>

      <div className="relative mt-6">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Explore more integrations"
          aria-label="Search integrations"
          className="w-full rounded-lg border border-border bg-muted py-2.5 pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-foreground/40"
        />
      </div>

      {q === "" ? (
        <div className="mt-8 space-y-8">
          {INTEGRATION_CATEGORIES.map((cat) => {
            const items = INTEGRATIONS.filter((i) => i.category === cat);
            if (!items.length) return null;
            return (
              <section key={cat}>
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  {cat}
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {items.map((def) => (
                    <IntegrationCard
                      key={def.id}
                      def={def}
                      snap={snapshot}
                      onConnected={onRefresh}
                      onDisconnected={onRefresh}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="mt-8">
          {filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No integrations match “{query}”. Black Whole doesn&apos;t offer that one yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filtered.map((def) => (
                <IntegrationCard
                  key={def.id}
                  def={def}
                  snap={snapshot}
                  onConnected={onRefresh}
                  onDisconnected={onRefresh}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Loads the real connection snapshot for the Integrations route. */
export function useConnectionSnapshot() {
  const [snap, setSnap] = useState<ConnectionSnapshot | null>(null);
  const [reload, setReload] = useState(0);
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
  const refresh = useCallback(() => setReload((n) => n + 1), []);
  return { snap, refresh };
}
