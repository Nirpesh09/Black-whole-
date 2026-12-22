// Admin → API usage: every model API the agent runs on, in one place.
// Route: /_authenticated/admin/api-usage (admin-only, enforced server-side).
//
// Honest numbers only: house provider pools show live configuration +
// live health (cooling down or ready) because none of them exposes a
// "remaining quota" endpoint — a remaining number there would be invented.
// Real remaining balances are fetched live for connected keys whose
// provider exposes a usage endpoint (OpenRouter, DeepSeek).

import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { amIAdmin } from "@/lib/watcher.functions";
import { getAdminApiUsage, type PoolApiRow } from "@/lib/admin-api-usage.functions";
import {
  listProviderConnections,
  refreshProviderUsage,
} from "@/lib/provider-connections.functions";

export const Route = createFileRoute("/_authenticated/admin/api-usage")({
  component: ApiUsageAdminPage,
});

type UsageJson =
  | { kind: "numbers"; label: string; used?: number; limit?: number | null; currency?: string }
  | { kind: "dashboard"; label: string; url: string }
  | null;

interface ConnectionRow {
  id: string;
  provider: string;
  label: string | null;
  key_hint: string | null;
  verified_at: string | null;
  last_error: string | null;
  usage: UsageJson;
}

function renderUsage(u: UsageJson): string {
  if (!u) return "—";
  if (u.kind === "numbers") {
    const cur = u.currency ? ` ${u.currency}` : "";
    if (u.used !== undefined && u.limit !== undefined && u.limit !== null) {
      return `Used ${u.used}${cur} · Limit ${u.limit}${cur}`;
    }
    if (u.limit !== undefined && u.limit !== null) {
      return `Balance ${u.limit}${cur}`;
    }
    return u.label;
  }
  return u.label;
}

function ApiUsageAdminPage() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [outage, setOutage] = useState(false);
  const [pools, setPools] = useState<PoolApiRow[]>([]);
  const [conns, setConns] = useState<ConnectionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const admin = await amIAdmin();
      setIsAdmin(admin.isAdmin);
      if (!admin.isAdmin) return;
      const [u, c] = await Promise.all([getAdminApiUsage(), listProviderConnections()]);
      setPools(u.pools);
      setOutage(u.outage);
      setConns((c ?? []) as ConnectionRow[]);
    } catch (err) {
      setMsg(`Load failed: ${err instanceof Error ? err.message : "unknown"}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const refreshOne = async (id: string) => {
    setRefreshingId(id);
    try {
      const usage = (await refreshProviderUsage({ data: { id } })) as UsageJson;
      setConns((prev) => prev.map((c) => (c.id === id ? { ...c, usage: usage ?? null } : c)));
      setMsg(usage ? "Usage refreshed from the provider." : "Provider returned no usage — see its dashboard.");
    } catch (err) {
      setMsg(`Refresh failed: ${err instanceof Error ? err.message : "unknown"}`);
    } finally {
      setRefreshingId(null);
    }
  };

  if (isAdmin === null || loading) {
    return (
      <div style={pageStyle}>
        <p style={{ color: "#888" }}>Loading API usage…</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div style={pageStyle}>
        <h1 style={{ color: "#fff" }}>Access denied</h1>
        <p style={{ color: "#888" }}>The API usage panel is for admins only.</p>
      </div>
    );
  }

  return (
    <div style={pageStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, color: "#fff", fontSize: 24 }}>🔌 API usage</h1>
          <p style={{ margin: "4px 0 0", color: "#888", fontSize: 13 }}>
            Every model API the agent runs on — live status, real balances where the provider exposes them
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <a href="/admin/watcher" style={{ ...btnStyle, textDecoration: "none", display: "inline-block" }}>
            👁️ Watcher
          </a>
          <a href="/admin/users" style={{ ...btnStyle, textDecoration: "none", display: "inline-block" }}>
            👥 Users
          </a>
          <button onClick={load} style={btnStyle}>
            Refresh
          </button>
        </div>
      </div>

      {msg && (
        <div style={{ ...noteStyle, marginBottom: 16 }}>
          {msg}
          <button onClick={() => setMsg(null)} style={{ ...btnStyle, marginLeft: 12, padding: "2px 8px" }}>
            ×
          </button>
        </div>
      )}

      <div style={{ ...noteStyle, marginBottom: 20 }}>
        <strong style={{ color: "#fff" }}>About “remaining”.</strong>{" "}
        <span style={{ color: "#aaa" }}>
          None of the house providers (Z.ai, xKiro, LLM7, DAHL, apmix, Cloudflare, AgentRouter) exposes a
          remaining-quota endpoint, so this panel shows their live status and key configuration instead of an
          invented number. Live remaining balances are fetched from the provider for connected keys below
          (OpenRouter, DeepSeek).
        </span>
      </div>

      {outage && (
        <div role="alert" style={{ ...noteStyle, marginBottom: 16, color: "#ff8888" }}>
          No eligible Auto build provider is currently available. Check provider health and
          key configuration below. This does not prove every account is out of quota.
        </div>
      )}
      <h2 style={h2Style}>House provider pools</h2>
      <div style={cardStyle}>
        <table style={tableStyle}>
          <thead>
            <tr>
              <th style={thStyle}>Provider</th>
              <th style={thStyle}>Serves</th>
              <th style={thStyle}>Key</th>
              <th style={thStyle}>Live status</th>
              <th style={thStyle}>Remaining</th>
            </tr>
          </thead>
          <tbody>
            {pools.map((p) => (
              <tr key={p.id} style={{ borderTop: "1px solid #22222c" }}>
                <td style={tdStyle}>
                  <div style={{ fontWeight: 600, color: "#fff" }}>{p.label}</div>
                  {p.note && <div style={{ fontSize: 11, color: "#a08050", marginTop: 2 }}>{p.note}</div>}
                </td>
                <td style={tdStyle}>{p.serves.length ? p.serves.join(", ") : "—"}</td>
                <td style={tdStyle}>
                  <span style={{ ...badgeStyle, marginLeft: 0, background: p.configured ? "#152a1a" : "#3a1518", color: p.configured ? "#66dd99" : "#ff8888" }}>
                    {p.configured ? "✓ Set" : "✗ Missing"}
                  </span>
                </td>
                <td style={tdStyle}>
                  <span style={{ ...badgeStyle, marginLeft: 0, background: p.health === "healthy" ? "#152a1a" : "#3a2f15", color: p.health === "healthy" ? "#66dd99" : "#ffcc66" }}>
                    {p.health.replaceAll("-", " ")}
                  </span>
                  {p.toolCapable !== undefined && <div style={{ fontSize: 11, color: "#aaa" }}>{p.toolCapable ? "Tools verified" : "No tools observed"}</div>}
                  {p.checkedAt && <div style={{ fontSize: 11, color: "#aaa" }}>{new Date(p.checkedAt).toLocaleString()}</div>}
                </td>
                <td style={{ ...tdStyle, fontSize: 12, color: "#aaa", maxWidth: 280 }}>
                  {p.remainingNote}
                  {p.dashboard && (
                    <>
                      {" "}
                      <a href={p.dashboard} target="_blank" rel="noreferrer" style={{ color: "#7c9cf0" }}>
                        Dashboard ↗
                      </a>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 style={h2Style}>Connected provider keys</h2>
      <div style={cardStyle}>
        <table style={tableStyle}>
          <thead>
            <tr>
              <th style={thStyle}>Provider</th>
              <th style={thStyle}>Key</th>
              <th style={thStyle}>Verified</th>
              <th style={thStyle}>Usage / remaining</th>
              <th style={thStyle}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {conns.map((c) => (
              <tr key={c.id} style={{ borderTop: "1px solid #22222c" }}>
                <td style={tdStyle}>
                  <div style={{ fontWeight: 600, color: "#fff" }}>{c.provider}</div>
                  {c.label && <div style={{ fontSize: 11, color: "#888" }}>{c.label}</div>}
                  {c.last_error && <div style={{ fontSize: 11, color: "#ff8888" }}>{c.last_error}</div>}
                </td>
                <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: 12 }}>{c.key_hint ?? "—"}</td>
                <td style={tdStyle}>{c.verified_at ? new Date(c.verified_at).toLocaleDateString() : "—"}</td>
                <td style={{ ...tdStyle, fontSize: 12 }}>
                  {renderUsage(c.usage)}
                  {c.usage?.kind === "dashboard" && c.usage.url && (
                    <>
                      {" "}
                      <a href={c.usage.url} target="_blank" rel="noreferrer" style={{ color: "#7c9cf0" }}>
                        Open ↗
                      </a>
                    </>
                  )}
                </td>
                <td style={tdStyle}>
                  <button
                    onClick={() => refreshOne(c.id)}
                    disabled={refreshingId === c.id}
                    style={{ ...btnStyle, padding: "4px 10px", fontSize: 12, opacity: refreshingId === c.id ? 0.5 : 1 }}
                  >
                    {refreshingId === c.id ? "Fetching…" : "Fetch live usage"}
                  </button>
                </td>
              </tr>
            ))}
            {conns.length === 0 && (
              <tr>
                <td colSpan={5} style={{ ...tdStyle, textAlign: "center", color: "#666" }}>
                  No provider keys connected. Connect keys in Settings → AI Providers.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const pageStyle: React.CSSProperties = {
  minHeight: "100vh",
  background: "#0a0a0f",
  color: "#e8e8ec",
  padding: "32px 24px",
  fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
};

const cardStyle: React.CSSProperties = {
  background: "#121218",
  border: "1px solid #22222c",
  borderRadius: 12,
  overflow: "hidden",
  overflowX: "auto",
  marginBottom: 28,
};

const h2Style: React.CSSProperties = { color: "#fff", fontSize: 17, margin: "0 0 12px" };

const tableStyle: React.CSSProperties = { width: "100%", borderCollapse: "collapse", fontSize: 13 };
const thStyle: React.CSSProperties = {
  textAlign: "left",
  padding: "10px 14px",
  color: "#888",
  fontSize: 11,
  textTransform: "uppercase",
  letterSpacing: "0.06em",
  whiteSpace: "nowrap",
};
const tdStyle: React.CSSProperties = { padding: "10px 14px", color: "#ddd", verticalAlign: "middle" };

const btnStyle: React.CSSProperties = {
  background: "#1a1a22",
  color: "#ddd",
  border: "1px solid #2a2a35",
  borderRadius: 8,
  padding: "8px 16px",
  fontSize: 13,
  cursor: "pointer",
};

const badgeStyle: React.CSSProperties = {
  display: "inline-block",
  background: "#1e1e28",
  color: "#aaa",
  borderRadius: 6,
  padding: "2px 8px",
  fontSize: 11,
  marginLeft: 8,
};

const noteStyle: React.CSSProperties = {
  background: "#14141c",
  border: "1px solid #2a2a35",
  borderRadius: 10,
  padding: "10px 14px",
  fontSize: 13,
  color: "#ddd",
};
