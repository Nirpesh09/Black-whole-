// Watcher banned screen — full-screen block shown to banned visitors.
// No access to site content; shows the reason and support contact.

export function BannedScreen({ reason, expiresAt }: { reason: string; expiresAt: string | null }) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        background: "#0a0a0f",
        color: "#e8e8ec",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
      }}
    >
      <div style={{ maxWidth: 440, textAlign: "center" }}>
        <div
          style={{
            width: 72,
            height: 72,
            border: "2px solid #ff4444",
            borderRadius: "50%",
            margin: "0 auto 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 32,
          }}
        >
          ⛔
        </div>
        <h1 style={{ margin: "0 0 12px", fontSize: 28, fontWeight: 700, color: "#fff" }}>
          Access Restricted
        </h1>
        <p style={{ margin: "0 0 20px", color: "#a0a0a8", fontSize: 15, lineHeight: 1.5 }}>
          Your access to Black Whole has been restricted by our Watcher system.
        </p>
        <div
          style={{
            background: "#14141c",
            border: "1px solid #2a2a35",
            borderRadius: 12,
            padding: 16,
            marginBottom: 24,
            textAlign: "left",
          }}
        >
          <div
            style={{
              fontSize: 11,
              color: "#888",
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              marginBottom: 8,
            }}
          >
            Reason
          </div>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{reason}</p>
          {expiresAt ? (
            <p style={{ margin: "12px 0 0", color: "#888", fontSize: 13 }}>
              Restriction lifts: {new Date(expiresAt).toLocaleString()}
            </p>
          ) : (
            <p style={{ margin: "12px 0 0", color: "#888", fontSize: 13 }}>
              Access stays restricted until it expires or is reviewed.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            padding: "10px 16px",
            color: "#e8e8ec",
            background: "#252532",
            border: "1px solid #41414b",
            borderRadius: 8,
          }}
        >
          Check access again
        </button>
        <p style={{ color: "#888", fontSize: 13 }}>
          If you believe this is a mistake, contact{" "}
          <a href="mailto:support@blackwhole.online" style={{ color: "#7c6cf0" }}>
            support@blackwhole.online
          </a>
        </p>
      </div>
    </div>
  );
}
