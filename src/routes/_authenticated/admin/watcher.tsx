import { adminUnbanAccount } from "@/lib/admin-ban.functions";
// Watcher admin panel — visitor monitoring, error log, and ban management.
// Route: /_authenticated/admin/watcher (admin-only, enforced server-side).

import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  amIAdmin,
  listVisitors,
  listWatcherErrors,
  listBans,
  banVisitor,
  unbanVisitor,
  analyzeVisitor,
  getOverviewStats,
  getTopPages,
  getErrorRate,
  getSlowPages,
  listRecentActions,
} from "@/lib/watcher.functions";

export const Route = createFileRoute("/_authenticated/admin/watcher")({
  component: WatcherAdminPage,
});

type Tab = "overview" | "visitors" | "errors" | "bans";

function timeAgo(iso: string | null): string {
  if (!iso) return "—";
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function riskColor(score: number): string {
  if (score >= 80) return "#ff4444";
  if (score >= 40) return "#ffaa00";
  return "#44dd77";
}

function WatcherAdminPage() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [visitors, setVisitors] = useState<any[]>([]);
  const [errors, setErrors] = useState<any[]>([]);
  const [bans, setBans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [banTarget, setBanTarget] = useState<{
    ipHash: string;
    ip: string;
    userId: string | null;
    signedIn: boolean;
  } | null>(null);
  const [banReason, setBanReason] = useState("");
  const [banExpiry, setBanExpiry] = useState("permanent");
  const [banAccount, setBanAccount] = useState(false);
  const [analyzing, setAnalyzing] = useState<string | null>(null);
  const [stats, setStats] = useState<any>(null);
  const [topPages, setTopPages] = useState<any[]>([]);
  const [errorDays, setErrorDays] = useState<any[]>([]);
  const [slowPages, setSlowPages] = useState<any[]>([]);
  const [recentActions, setRecentActions] = useState<any[]>([]);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const admin = await amIAdmin();
      setIsAdmin(admin.isAdmin);
      if (!admin.isAdmin) return;
      const [v, e, b, s, tp, er, sp, ra] = await Promise.all([
        listVisitors({ data: { limit: 100, offset: 0 } }),
        listWatcherErrors({ data: { limit: 100 } }),
        listBans(),
        getOverviewStats(),
        getTopPages({ data: { limit: 10, days: 7 } }),
        getErrorRate({ data: { days: 7 } }),
        getSlowPages({ data: { limit: 10, days: 7 } }),
        listRecentActions({ data: { limit: 30 } }),
      ]);
      setVisitors(v.visitors);
      setErrors(e.errors);
      setBans(b.bans);
      setStats(s);
      setTopPages(tp.pages);
      setErrorDays(er.days);
      setSlowPages(sp.pages);
      setRecentActions(ra.actions);
    } catch (err) {
      setActionMsg(`Load failed: ${err instanceof Error ? err.message : "unknown"}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const doBan = async () => {
    if (!banTarget || !banReason.trim()) return;
    try {
      const expiresAt =
        banExpiry === "permanent"
          ? undefined
          : new Date(Date.now() + parseInt(banExpiry, 10) * 3600 * 1000).toISOString();
      await banVisitor({ data: {
        ipHash: banTarget.ipHash,
        reason: banReason.trim(),
        expiresAt,
        userId: banTarget.userId || undefined,
        banAccount: banAccount && !!banTarget.userId,
      } });
      setActionMsg(`Banned ${banTarget.ip}${banAccount && banTarget.userId ? " (+ account)" : ""}`);
      setBanTarget(null);
      setBanReason("");
      setBanAccount(false);
      await load();
    } catch (err) {
      setActionMsg(`Ban failed: ${err instanceof Error ? err.message : "unknown"}`);
    }
  };

  const doUnban = async (ipHash: string) => {
    try {
      await unbanVisitor({ data: { ipHash } });
      setActionMsg("Network restriction removed. Account restrictions are separate.");
      await load();
    } catch (err) {
      setActionMsg(`Unban failed: ${err instanceof Error ? err.message : "unknown"}`);
    }
  };

  const doAnalyze = async (visitorId: string) => {
    setAnalyzing(visitorId);
    try {
      const r = await analyzeVisitor({ data: { visitorId } });
      setActionMsg(
        `Risk ${r.riskScore}/100 — ${r.signals.join("; ") || "no signals"}${r.autoBanned ? " — AUTO-BANNED" : ""}`,
      );
      await load();
    } catch (err) {
      setActionMsg(`Analysis failed: ${err instanceof Error ? err.message : "unknown"}`);
    } finally {
      setAnalyzing(null);
    }
  };

  if (isAdmin === null || loading) {
    return (
      <div style={pageStyle}>
        <p style={{ color: "#888" }}>Loading Watcher…</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div style={pageStyle}>
        <h1 style={{ color: "#fff" }}>Access denied</h1>
        <p style={{ color: "#888" }}>The Watcher panel is for admins only.</p>
      </div>
    );
  }

  return (
    <div style={pageStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, color: "#fff", fontSize: 24 }}>👁️ Watcher</h1>
          <p style={{ margin: "4px 0 0", color: "#888", fontSize: 13 }}>
            Every visitor tracked · errors auto-reported · AI auto-bans threats
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <a href="/admin/users" style={{ ...btnStyle, textDecoration: "none", display: "inline-block" }}>
            👥 Users
          </a>
          <a href="/admin/api-usage" style={{ ...btnStyle, textDecoration: "none", display: "inline-block" }}>
            🔌 API usage
          </a>
          <button onClick={load} style={btnStyle}>
            Refresh
          </button>
        </div>
      </div>

      {actionMsg && (
        <div style={{ ...noteStyle, marginBottom: 16 }}>
          {actionMsg}
          <button onClick={() => setActionMsg(null)} style={{ ...btnStyle, marginLeft: 12, padding: "2px 8px" }}>
            ×
          </button>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
        {(["overview", "visitors", "errors", "bans"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              ...btnStyle,
              background: tab === t ? "#7c6cf0" : "#1a1a22",
              color: tab === t ? "#fff" : "#aaa",
              textTransform: "capitalize",
            }}
          >
            {t} {t === "visitors" ? `(${visitors.length})` : t === "errors" ? `(${errors.length})` : t === "bans" ? `(${bans.filter((b: any) => b.active).length})` : ""}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div>
          {/* Stat cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 20 }}>
            {[
              { label: "Visitors today", value: stats?.visitorsToday ?? "—", color: "#7c6cf0" },
              { label: "Visitors this week", value: stats?.visitorsWeek ?? "—", color: "#7c6cf0" },
              { label: "Page views today", value: stats?.pageViewsToday ?? "—", color: "#44aaff" },
              { label: "Errors today", value: stats?.errorsToday ?? "—", color: (stats?.errorsToday || 0) > 0 ? "#ff6666" : "#44dd77" },
              { label: "Active bans", value: stats?.activeBans ?? "—", color: "#ffaa00" },
              { label: "Agent queue pending", value: stats?.queuePending ?? "—", color: "#cc88ff" },
              { label: "Actions today", value: stats?.actionsToday ?? "—", color: "#44dd77" },
            ].map((s) => (
              <div key={s.label} style={{ ...cardStyle, padding: "14px 16px" }}>
                <div style={{ fontSize: 26, fontWeight: 700, color: s.color }}>{s.value}</div>
                <div style={{ fontSize: 12, color: "#888", marginTop: 4 }}>{s.label}</div>
              </div>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
            {/* Top pages */}
            <div style={cardStyle}>
              <h3 style={h3Style}>Top pages (7 days)</h3>
              {topPages.length === 0 ? (
                <p style={{ color: "#666", fontSize: 13 }}>No page views yet.</p>
              ) : (
                <table style={tableStyle}>
                  <tbody>
                    {topPages.map((p: any) => (
                      <tr key={p.path} style={{ borderTop: "1px solid #22222c" }}>
                        <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: 12 }}>{p.path}</td>
                        <td style={{ ...tdStyle, textAlign: "right", fontWeight: 600 }}>{p.views}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Error rate */}
            <div style={cardStyle}>
              <h3 style={h3Style}>Errors per day (7 days)</h3>
              {errorDays.length === 0 ? (
                <p style={{ color: "#666", fontSize: 13 }}>No errors recorded. 🎉</p>
              ) : (
                <table style={tableStyle}>
                  <tbody>
                    {errorDays.map((d: any) => (
                      <tr key={d.day} style={{ borderTop: "1px solid #22222c" }}>
                        <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: 12 }}>{d.day}</td>
                        <td style={{ ...tdStyle, textAlign: "right" }}>
                          <span style={{ color: d.total > 0 ? "#ff6666" : "#44dd77", fontWeight: 600 }}>{d.total}</span>
                        </td>
                        <td style={{ ...tdStyle, fontSize: 11, color: "#888" }}>
                          {Object.entries(d.byType || {}).map(([k, v]) => `${k}: ${v}`).join(", ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Slow pages */}
            <div style={cardStyle}>
              <h3 style={h3Style}>Slowest pages (avg load)</h3>
              {slowPages.length === 0 ? (
                <p style={{ color: "#666", fontSize: 13 }}>Not enough data yet.</p>
              ) : (
                <table style={tableStyle}>
                  <tbody>
                    {slowPages.map((p: any) => (
                      <tr key={p.path} style={{ borderTop: "1px solid #22222c" }}>
                        <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: 12 }}>{p.path}</td>
                        <td style={{ ...tdStyle, textAlign: "right", color: p.avgMs > 3000 ? "#ff6666" : p.avgMs > 1500 ? "#ffaa00" : "#44dd77", fontWeight: 600 }}>
                          {p.avgMs}ms
                        </td>
                        <td style={{ ...tdStyle, fontSize: 11, color: "#888" }}>n={p.samples}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Recent actions */}
            <div style={cardStyle}>
              <h3 style={h3Style}>Recent user actions</h3>
              {recentActions.length === 0 ? (
                <p style={{ color: "#666", fontSize: 13 }}>No actions tracked yet.</p>
              ) : (
                <table style={tableStyle}>
                  <tbody>
                    {recentActions.slice(0, 15).map((a: any) => (
                      <tr key={a.id} style={{ borderTop: "1px solid #22222c" }}>
                        <td style={{ ...tdStyle, fontSize: 12 }}>
                          <span style={{ ...badgeStyle, marginLeft: 0, background: "#1a2a3a", color: "#66bbff" }}>{a.action}</span>
                        </td>
                        <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: 11, color: "#888" }}>{a.path || "—"}</td>
                        <td style={{ ...tdStyle, fontSize: 11, color: "#666" }}>{timeAgo(a.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "visitors" && (
        <div style={cardStyle}>
          <table style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>IP address</th>
                <th style={thStyle}>User</th>
                <th style={thStyle}>Browser / OS</th>
                <th style={thStyle}>Device</th>
                <th style={thStyle}>Views</th>
                <th style={thStyle}>Risk</th>
                <th style={thStyle}>Last seen</th>
                <th style={thStyle}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visitors.map((v) => (
                <tr key={v.id} style={{ borderTop: "1px solid #22222c" }}>
                  <td style={tdStyle}>
                    <span style={{ fontFamily: "monospace" }} title={v.user_agent || ""}>
                      {v.ip || "—"}
                    </span>
                    {v.banned && <span style={{ ...badgeStyle, background: "#3a1518", color: "#ff8888" }}>banned</span>}
                  </td>
                  <td style={tdStyle}>
                    {v.signedIn ? (
                      <span style={{ ...badgeStyle, background: "#152a1a", color: "#66dd99", marginLeft: 0 }}>
                        👤 Signed in
                      </span>
                    ) : (
                      <span style={{ ...badgeStyle, background: "#1e1e28", color: "#888", marginLeft: 0 }}>
                        Anonymous
                      </span>
                    )}
                  </td>
                  <td style={tdStyle} title={v.user_agent || ""}>
                    {v.browser || "—"} / {v.os || "—"}
                  </td>
                  <td style={tdStyle}>{v.device || "—"}</td>
                  <td style={tdStyle}>{v.page_views}</td>
                  <td style={tdStyle}>
                    <span style={{ color: riskColor(v.risk_score || 0), fontWeight: 600 }}>{v.risk_score || 0}</span>
                  </td>
                  <td style={tdStyle}>{timeAgo(v.last_seen)}</td>
                  <td style={tdStyle}>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        onClick={() => doAnalyze(v.id)}
                        disabled={analyzing === v.id}
                        style={{ ...btnStyle, padding: "4px 10px", fontSize: 12 }}
                        title="AI risk analysis (auto-bans at 80+)"
                      >
                        {analyzing === v.id ? "…" : "🤖 Analyze"}
                      </button>
                      {v.banned ? (
                        <>
                          {v.networkBanned && <button onClick={() => v.ip_hash && doUnban(v.ip_hash)} style={{ ...btnStyle, padding: "4px 10px", fontSize: 12 }}>Unban IP</button>}
                          {v.accountBanned && v.user_id && <button onClick={async () => { try { const result = await adminUnbanAccount({data:{userId:v.user_id}}); setActionMsg(result.email?.sent ? "Account restriction lifted; notice sent" : "Account restriction lifted; notice not sent"); await load(); } catch (error) { setActionMsg(error instanceof Error ? error.message : "Account unban failed"); } }} style={{ ...btnStyle, padding: "4px 10px", fontSize: 12 }}>Unban account</button>}
                        </>
                      ) : (
                        <button
                          onClick={() =>
                            v.ip_hash &&
                            setBanTarget({
                              ipHash: v.ip_hash,
                              ip: v.ip || "?",
                              userId: v.user_id || null,
                              signedIn: !!v.signedIn,
                            })
                          }
                          style={{ ...btnStyle, padding: "4px 10px", fontSize: 12, background: "#3a1518", color: "#ff8888" }}
                        >
                          Ban
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {visitors.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ ...tdStyle, textAlign: "center", color: "#666" }}>
                    No visitors tracked yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "errors" && (
        <div style={cardStyle}>
          <table style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>Type</th>
                <th style={thStyle}>Message</th>
                <th style={thStyle}>Page</th>
                <th style={thStyle}>Auto-fix</th>
                <th style={thStyle}>Time</th>
              </tr>
            </thead>
            <tbody>
              {errors.map((e) => (
                <tr key={e.id} style={{ borderTop: "1px solid #22222c" }}>
                  <td style={tdStyle}>
                    <span style={badgeStyle}>{e.error_type}</span>
                  </td>
                  <td style={{ ...tdStyle, maxWidth: 320, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={e.message}>
                    {e.message}
                  </td>
                  <td style={{ ...tdStyle, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={e.url || ""}>
                    {e.url ? new URL(e.url).pathname : "—"}
                  </td>
                  <td style={tdStyle} title={e.auto_fix_result || ""}>
                    {e.auto_fix_attempted ? "✅ attempted" : "—"}
                  </td>
                  <td style={tdStyle}>{timeAgo(e.created_at)}</td>
                </tr>
              ))}
              {errors.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ ...tdStyle, textAlign: "center", color: "#666" }}>
                    No errors reported. Clean. ✨
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "bans" && (
        <div style={cardStyle}>
          <table style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>IP</th>
                <th style={thStyle}>Reason</th>
                <th style={thStyle}>By</th>
                <th style={thStyle}>Expires</th>
                <th style={thStyle}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {bans.map((b) => (
                <tr key={b.id} style={{ borderTop: "1px solid #22222c", opacity: b.active ? 1 : 0.5 }}>
                  <td style={{ ...tdStyle, fontFamily: "monospace" }}>{b.ip_display || b.ip_hash.slice(0, 12) + "…"}</td>
                  <td style={{ ...tdStyle, maxWidth: 300 }}>{b.reason}</td>
                  <td style={tdStyle}>
                    <span style={badgeStyle}>{b.banned_by === "ai_watcher" ? "🤖 AI" : "👤 admin"}</span>
                  </td>
                  <td style={tdStyle}>{b.expires_at ? new Date(b.expires_at).toLocaleString() : "permanent"}</td>
                  <td style={tdStyle}>
                    {b.active && (
                      <button onClick={() => doUnban(b.ip_hash)} style={{ ...btnStyle, padding: "4px 10px", fontSize: 12 }}>
                        Unban IP
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {bans.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ ...tdStyle, textAlign: "center", color: "#666" }}>
                    No bans. Everyone behaving. 🎉
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {banTarget && (
        <div style={modalOverlay} onClick={() => setBanTarget(null)}>
          <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: "0 0 12px", color: "#fff" }}>Ban {banTarget.ip}?</h3>
            {banTarget.signedIn && (
              <div style={{ color: "#888", fontSize: 13, marginBottom: 4 }}>
                <span style={{ ...badgeStyle, background: "#152a1a", color: "#66dd99", marginLeft: 0 }}>
                  👤 Signed-in user
                </span>
              </div>
            )}
            <label style={labelStyle}>Reason (shown to the visitor + emailed)</label>
            <textarea
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="e.g. Spamming the build API"
              style={{ ...inputStyle, minHeight: 70 }}
            />
            {banTarget.signedIn && (
              <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, fontSize: 13, color: "#ddd", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={banAccount}
                  onChange={(e) => setBanAccount(e.target.checked)}
                  style={{ width: 16, height: 16, accentColor: "#a02020" }}
                />
                Also ban their account (blocks them even if their IP changes)
              </label>
            )}
            <label style={labelStyle}>Duration</label>
            <select value={banExpiry} onChange={(e) => setBanExpiry(e.target.value)} style={inputStyle}>
              <option value="permanent">Permanent</option>
              <option value="1">1 hour</option>
              <option value="24">24 hours</option>
              <option value="168">7 days</option>
              <option value="720">30 days</option>
            </select>
            <div style={{ display: "flex", gap: 8, marginTop: 16, justifyContent: "flex-end" }}>
              <button onClick={() => { setBanTarget(null); setBanAccount(false); }} style={btnStyle}>
                Cancel
              </button>
              <button
                onClick={doBan}
                disabled={!banReason.trim()}
                style={{ ...btnStyle, background: "#a02020", color: "#fff", opacity: banReason.trim() ? 1 : 0.5 }}
              >
                Ban visitor{banAccount && banTarget.signedIn ? " + account" : ""}
              </button>
            </div>
          </div>
        </div>
      )}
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
};

const h3Style: React.CSSProperties = {
  margin: "0 0 12px",
  color: "#fff",
  fontSize: 15,
  fontWeight: 600,
};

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

const modalOverlay: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "rgba(0,0,0,0.7)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 1000,
  padding: 20,
};

const modalStyle: React.CSSProperties = {
  background: "#14141c",
  border: "1px solid #2a2a35",
  borderRadius: 14,
  padding: 24,
  width: "100%",
  maxWidth: 440,
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 12,
  color: "#888",
  margin: "12px 0 6px",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  background: "#0e0e14",
  border: "1px solid #2a2a35",
  borderRadius: 8,
  padding: "10px 12px",
  color: "#fff",
  fontSize: 14,
  boxSizing: "border-box",
};
