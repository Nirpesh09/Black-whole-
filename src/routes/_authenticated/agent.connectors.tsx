import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Loader2, Plug } from "lucide-react";
import { listConnectors, setConnectorStatus } from "@/lib/agent-settings.functions";
import { useAgentContext } from "@/components/agent/agent-context";

export const Route = createFileRoute("/_authenticated/agent/connectors")({
  component: ConnectorsRoute,
});

type Connector = {
  key: string;
  name: string;
  type: string;
  desc: string;
  emoji: string;
  available: boolean;
};

const CONNECTORS: Connector[] = [
  { key: "google", name: "Google", type: "oauth", emoji: "🔗", desc: "Search Console, Sheets & Drive access.", available: true },
  { key: "slack", name: "Slack", type: "oauth", emoji: "💬", desc: "Send alerts & reports to your channels.", available: true },
  { key: "github", name: "GitHub", type: "oauth", emoji: "🐙", desc: "Repos, issues & deploy signals.", available: false },
  { key: "notion", name: "Notion", type: "oauth", emoji: "📝", desc: "Read & write pages and databases.", available: false },
  { key: "stripe", name: "Stripe", type: "api_key", emoji: "💳", desc: "Revenue, customers & payment events.", available: false },
  { key: "linear", name: "Linear", type: "oauth", emoji: "📐", desc: "Create & track issues from chat.", available: false },
  { key: "gmail", name: "Gmail", type: "oauth", emoji: "✉️", desc: "Draft & send emails on your behalf.", available: false },
  { key: "discord", name: "Discord", type: "oauth", emoji: "🎮", desc: "Post updates to your servers.", available: false },
];

function ConnectorsRoute() {
  const { agentId } = useAgentContext();
  const listFn = useServerFn(listConnectors);
  const setFn = useServerFn(setConnectorStatus);
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const rows = (await listFn({ data: { agentId } })) as {
          connector_name: string;
          status: string | null;
        }[];
        const map: Record<string, string> = {};
        rows.forEach((r) => (map[r.connector_name] = r.status ?? "disconnected"));
        setStatuses(map);
      } catch {
        /* ignore */
      } finally {
        setLoading(false);
      }
    })();
  }, [agentId, listFn]);

  async function toggle(c: Connector) {
    if (!c.available) return;
    const connected = statuses[c.key] === "connected";
    const next = connected ? "disconnected" : "connected";
    setBusy(c.key);
    try {
      await setFn({
        data: {
          agentId,
          connectorName: c.key,
          connectorType: c.type,
          status: next,
        },
      });
      setStatuses((prev) => ({ ...prev, [c.key]: next }));
      toast.success(next === "connected" ? `${c.name} connected` : `${c.name} disconnected`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update connector");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-2xl border p-6" style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}>
      <div className="mb-1 flex items-center gap-2">
        <Plug className="h-5 w-5" style={{ color: "#6366F1" }} />
        <h2 className="text-lg font-bold" style={{ color: "#1A1A1A" }}>
          Connectors
        </h2>
      </div>
      <p className="mb-5 text-sm" style={{ color: "#6B6B6B" }}>
        Give your agent access to the tools you already use. More providers unlock as their
        credentials are added.
      </p>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: "#6366F1" }} />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {CONNECTORS.map((c) => {
            const connected = statuses[c.key] === "connected";
            return (
              <div
                key={c.key}
                className="flex items-start justify-between gap-3 rounded-xl border p-4"
                style={{ borderColor: connected ? "#6366F1" : "#E5E5E0", background: "#FAFAF8" }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{c.emoji}</span>
                    <span className="font-semibold" style={{ color: "#1A1A1A" }}>
                      {c.name}
                    </span>
                    {connected && (
                      <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold" style={{ background: "rgba(22,163,74,0.12)", color: "#16A34A" }}>
                        <Check className="h-3 w-3" /> Connected
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs" style={{ color: "#6B6B6B" }}>
                    {c.desc}
                  </p>
                </div>
                {c.available ? (
                  <button
                    onClick={() => toggle(c)}
                    disabled={busy === c.key}
                    className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60"
                    style={
                      connected
                        ? { border: "1px solid #E5E5E0", color: "#6B6B6B", background: "#FFFFFF" }
                        : { background: "#6366F1", color: "#FFFFFF" }
                    }
                  >
                    {busy === c.key ? "…" : connected ? "Disconnect" : "Connect"}
                  </button>
                ) : (
                  <span className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium" style={{ background: "#F3F3F1", color: "#9A9A94" }}>
                    Coming soon
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
