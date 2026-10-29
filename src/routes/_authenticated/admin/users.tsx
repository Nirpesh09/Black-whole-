// Users admin page — every visitor in one place: signed-up accounts AND anonymous.
// Route: /_authenticated/admin/users (admin-only, enforced server-side).
// Names resolve from account identity when signed in; anonymous visitors show
// "Visitor #xxxx" (browsers never expose real names).

import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  amIAdmin,
  listAllUsers,
  banVisitor,
  unbanVisitor,
} from "@/lib/watcher.functions";
import {
  getUserActivityStats,
  type UserActivity,
} from "@/lib/admin-api-usage.functions";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: UsersAdminPage,
});

type StatusFilter = "all" | "active" | "banned" | "signed_in" | "anonymous";

interface UserRow {
  id: string;
  ipHash: string;
  ip: string;
  userAgent: string;
  browser: string;
  browserVersion: string;
  os: string;
  device: string;
  country: string | null;
  city: string | null;
  firstSeen: string;
  lastSeen: string;
  pageViews: number;
  riskScore: number;
  userId: string | null;
  name: string;
  email: string | null;
  knownAs: string | null;
  signedIn: boolean;
  banned: boolean;
  /** Build activity, merged in after load (admin-api-usage.functions). */
  projects?: number;
  runs?: number;
  lastRunAt?: string | null;
  lastRunStatus?: string | null;
}

const PAGE_SIZE = 50;

function timeAgo(iso: string | null): string {
  if (!iso) return "—";
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function UsersAdminPage() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [loading, setLoading] = useState(true);
  const [banTarget, setBanTarget] = useState<UserRow | null>(null);
  const [banReason, setBanReason] = useState("");
  const [banExpiry, setBanExpiry] = useState("permanent");
  const [banAccount, setBanAccount] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const admin = await amIAdmin();
      setIsAdmin(admin.isAdmin);
      if (!admin.isAdmin) return;
      const r = await listAllUsers({ data: { limit: PAGE_SIZE, offset, search, status } });
      const rows = r.users as UserRow[];
      // Merge per-user build activity (projects + agent runs) for signed-in users.
      try {
        const ids = rows.map((u) => u.userId).filter((id): id is string => !!id);
        if (ids.length) {
          const stats = (await getUserActivityStats({ data: { userIds: ids } })) as Record<string, UserActivity>;
          for (const u of rows) {
            const s = u.userId ? stats[u.userId] : undefined;
            if (s) {
              u.projects = s.projects;
              u.runs = s.runs;
              u.lastRunAt = s.lastRunAt;
              u.lastRunStatus = s.lastRunStatus;
            }
          }
        }
      } catch {
        // Activity stats are additive — the user list must still render if they fail.
      }
      setUsers(rows);
      setTotal(r.total);
    } catch (err) {
      setActionMsg(`Load failed: ${err instanceof Error ? err.message : "unknown"}`);
    } finally {
      setLoading(false);
    }
  }, [offset, search, status]);

  useEffect(() => {
    load();
  }, [load]);

  const doSearch = () => {
    setOffset(0);
    setSearch(searchInput.trim());
  };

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
        userEmail: banTarget.email || undefined,
        banAccount: banAccount && !!banTarget.userId,
      } });
      setActionMsg(
        `Banned ${banTarget.name} (${banTarget.ip})${banAccount && banTarget.userId ? " + account" : ""}`,
      );
      setBanTarget(null);
      setBanReason("");
      setBanAccount(false);
      await load();
    } catch (err) {
      setActionMsg(`Ban failed: ${err instanceof Error ? err.message : "unknown"}`);
    }
  };

  const doUnban = async (u: UserRow) => {
    try {
      await unbanVisitor({ data: { ipHash: u.ipHash, userId: u.userId || undefined } });
      setActionMsg(`Unbanned ${u.name}`);
      await load();
    } catch (err) {
      setActionMsg(`Unban failed: ${err instanceof Error ? err.message : "unknown"}`);
    }
  };

  if (isAdmin === null || loading) {
    return (
      <div style={pageStyle}>
        <p style={{ color: "#888" }}>Loading Users…</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div style={pageStyle}>
        <h1 style={{ color: "#fff" }}>Access denied</h1>
        <p style={{ color: "#888" }}>The Users panel is for admins only.</p>
      </div>
    );
  }

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageNum = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <div style={pageStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, color: "#fff", fontSize: 24 }}>👥 Users</h1>
          <p style={{ margin: "4px 0 0", color: "#888", fontSize: 13 }}>
            Every visitor — signed-up accounts and anonymous — with IP, browser, device and ban controls
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <a href="/admin/watcher" style={{ ...btnStyle, textDecoration: "none", display: "inline-block" }}>
            👁️ Watcher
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

      {/* Search + status filter */}
      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        <input
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && doSearch()}
          placeholder="Search IP, name, email, browser…"
          style={{ ...inputStyle, maxWidth: 320 }}
        />
        <button onClick={doSearch} style={btnStyle}>
          Search
        </button>
        {(["all", "active", "banned", "signed_in", "anonymous"] as StatusFilter[]).map((s) => (
          <button
            key={s}
            onClick={() => {
              setStatus(s);
              setOffset(0);
            }}
            style={{
              ...btnStyle,
              background: status === s ? "#7c6cf0" : "#1a1a22",
              color: status === s ? "#fff" : "#aaa",
              textTransform: "capitalize",
            }}
          >
            {s.replace("_", " ")}
          </button>
        ))}
      </div>

      <div style={cardStyle}>
        <table style={tableStyle}>
          <thead>
            <tr>
              <th style={thStyle}>Status</th>
              <th style={thStyle}>Name</th>
              <th style={thStyle}>IP address</th>
              <th style={thStyle}>Browser</th>
              <th style={thStyle}>OS / Device</th>
              <th style={thStyle}>Location</th>
              <th style={thStyle}>Views</th>
              <th style={thStyle}>Last seen</th>
              <th style={thStyle}>Projects</th>
              <th style={thStyle}>Runs</th>
              <th style={thStyle}>Last run</th>
              <th style={thStyle}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} style={{ borderTop: "1px solid #22222c" }}>
                <td style={tdStyle}>
                  <span
                    style={{
                      ...badgeStyle,
                      marginLeft: 0,
                      background: u.banned ? "#3a1518" : "#152a1a",
                      color: u.banned ? "#ff8888" : "#66dd99",
                    }}
                  >
                    {u.banned ? "🔴 Banned" : "🟢 Active"}
                  </span>
                </td>
                <td style={tdStyle}>
                  <div style={{ fontWeight: 600, color: "#fff" }}>{u.name}</div>
                  <div style={{ fontSize: 11, color: "#888", marginTop: 2 }}>
                    {u.signedIn ? (
                      <span style={{ ...badgeStyle, background: "#152a1a", color: "#66dd99", marginLeft: 0 }}>
                        👤 {u.email || "Signed in"}
                      </span>
                    ) : (
                      <span style={{ ...badgeStyle, background: "#1e1e28", color: "#888", marginLeft: 0 }}>
                        Anonymous
                      </span>
                    )}
                    {u.knownAs && (
                      <span style={{ marginLeft: 6, color: "#a08050" }} title="This IP previously signed in">
                        previously: {u.knownAs}
                      </span>
                    )}
                  </div>
                </td>
                <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: 12 }} title={u.userAgent || ""}>
                  {u.ip}
                </td>
                <td style={tdStyle} title={u.userAgent || ""}>
                  {u.browser}
                  {u.browserVersion ? <span style={{ color: "#888" }}> {u.browserVersion}</span> : ""}
                </td>
                <td style={tdStyle}>
                  {u.os} <span style={{ color: "#666" }}>· {u.device}</span>
                </td>
                <td style={tdStyle}>
                  {[u.city, u.country].filter(Boolean).join(", ") || "—"}
                </td>
                <td style={tdStyle}>{u.pageViews}</td>
                <td style={tdStyle}>{timeAgo(u.lastSeen)}</td>
                <td style={tdStyle}>{u.signedIn ? (u.projects ?? "—") : "—"}</td>
                <td style={tdStyle}>{u.signedIn ? (u.runs ?? "—") : "—"}</td>
                <td style={tdStyle}>
                  {u.signedIn ? (u.lastRunAt ? `${timeAgo(u.lastRunAt)}${u.lastRunStatus ? ` · ${u.lastRunStatus}` : ""}` : "—") : "—"}
                </td>
                <td style={tdStyle}>
                  {u.banned ? (
                    <button onClick={() => doUnban(u)} style={{ ...btnStyle, padding: "4px 10px", fontSize: 12 }}>
                      Unban
                    </button>
                  ) : (
                    <button
                      onClick={() => setBanTarget(u)}
                      style={{ ...btnStyle, padding: "4px 10px", fontSize: 12, background: "#3a1518", color: "#ff8888" }}
                    >
                      Ban
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr>
                <td colSpan={12} style={{ ...tdStyle, textAlign: "center", color: "#666" }}>
                  No users found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 16, color: "#888", fontSize: 13 }}>
        <button
          onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
          disabled={offset === 0}
          style={{ ...btnStyle, opacity: offset === 0 ? 0.4 : 1 }}
        >
          ← Prev
        </button>
        <span>
          Page {pageNum} of {pageCount} · {total} users
        </span>
        <button
          onClick={() => setOffset(offset + PAGE_SIZE)}
          disabled={offset + PAGE_SIZE >= total}
          style={{ ...btnStyle, opacity: offset + PAGE_SIZE >= total ? 0.4 : 1 }}
        >
          Next →
        </button>
      </div>

      {/* Ban modal */}
      {banTarget && (
        <div style={modalOverlay} onClick={() => setBanTarget(null)}>
          <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: "0 0 4px", color: "#fff" }}>
              Ban {banTarget.name}?
            </h3>
            <p style={{ margin: "0 0 8px", color: "#888", fontSize: 13, fontFamily: "monospace" }}>
              {banTarget.ip}
            </p>
            {banTarget.signedIn && (
              <div style={{ color: "#888", fontSize: 13, marginBottom: 4 }}>
                <span style={{ ...badgeStyle, background: "#152a1a", color: "#66dd99", marginLeft: 0 }}>
                  👤 Signed-in user{banTarget.email ? ` · ${banTarget.email}` : ""}
                </span>
              </div>
            )}
            {!banTarget.signedIn && (
              <p style={{ color: "#888", fontSize: 12, margin: "0 0 4px" }}>
                Anonymous visitor — the ban applies to their IP address.
                {banTarget.email ? ` They will be emailed at ${banTarget.email}.` : " No email on file."}
              </p>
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
                Ban user{banAccount && banTarget.signedIn ? " + account" : ""}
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
