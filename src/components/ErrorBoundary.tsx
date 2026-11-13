import React, { Component, ErrorInfo, ReactNode } from "react";
import { WarpLogo } from "@/components/WarpLogo";
import { reportCrash } from "@/lib/user-error-reporter";

interface Props {
  children: ReactNode;
}
interface State {
  hasError: boolean;
  errorText: string;
}

// ─── Stale-chunk self-heal ───────────────────────────────────────────────────
// After a deploy, an open tab still holds the previous build's HTML, which
// references hashed chunks the new deploy has replaced. The next lazy route
// load then throws "Failed to fetch dynamically imported module" and the
// visitor lands on this screen even though the site itself is fine. When the
// caught error is a chunk-load failure, reload once so the tab fetches fresh
// HTML and the current chunks. The timestamp guard (one auto-reload per
// minute per tab) keeps a genuinely broken chunk from reload-looping: on a
// second failure inside the window the error screen shows as normal and the
// visitor can tap Refresh Page.
const STALE_CHUNK_RELOAD_KEY = "bw-chunk-reload-at";
const STALE_CHUNK_RELOAD_WINDOW_MS = 60_000;

function isStaleChunkError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  return (
    message.includes("Failed to fetch dynamically imported module") ||
    message.includes("Loading chunk") ||
    message.includes("Importing a module script failed")
  );
}

function reloadOnceForStaleChunk(): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(STALE_CHUNK_RELOAD_KEY) || 0);
    if (Date.now() - last < STALE_CHUNK_RELOAD_WINDOW_MS) return false;
    window.sessionStorage.setItem(STALE_CHUNK_RELOAD_KEY, String(Date.now()));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorText: "" };
  }

  static getDerivedStateFromError(error: unknown): State {
    const errorText =
      error instanceof Error
        ? `${error.name}: ${error.message}`
        : typeof error === "string"
          ? error
          : "Unknown error";
    return { hasError: true, errorText };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error("Black Whole ErrorBoundary caught:", error, info?.componentStack);
    // Stale chunk from an older deploy: reload once for fresh HTML/chunks.
    // If it reloads, the visitor never sees this screen; if the guard
    // blocks a second reload, fall through to the normal error screen.
    if (isStaleChunkError(error) && reloadOnceForStaleChunk()) return;
    // 24/7 watcher: tell the owner a real visitor just saw the crash screen.
    reportCrash(error);
  }

  render() {
    if (this.state.hasError) {
      const reportHref =
        `/issue?from=error` +
        `&msg=${encodeURIComponent(this.state.errorText.slice(0, 300))}` +
        `&url=${encodeURIComponent(typeof window !== "undefined" ? window.location.href : "")}`;
      return (
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "#0f0f1a",
            color: "#e2e8f0",
            textAlign: "center",
            padding: "2rem",
            gap: "1rem",
          }}
        >
          <WarpLogo size={64} animated={false} />
          <h1 style={{ fontSize: "1.5rem", margin: 0 }}>Something went wrong</h1>
          <p style={{ opacity: 0.6, maxWidth: 420 }}>
            An unexpected error occurred. Please refresh to continue.
          </p>
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
            <button
              onClick={() => window.location.reload()}
              style={{
                marginTop: "0.5rem",
                padding: "0.75rem 2rem",
                background: "#6366f1",
                color: "#fff",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
                fontWeight: 600,
              }}
            >
              Refresh Page
            </button>
            <a
              href={reportHref}
              style={{
                marginTop: "0.5rem",
                padding: "0.75rem 2rem",
                background: "transparent",
                color: "#e2e8f0",
                border: "1px solid rgba(255,255,255,0.25)",
                borderRadius: "8px",
                cursor: "pointer",
                fontWeight: 600,
                textDecoration: "none",
                display: "inline-block",
              }}
            >
              Report this issue
            </a>
          </div>
          {this.state.errorText && (
            <details
              style={{
                marginTop: "1rem",
                maxWidth: 560,
                textAlign: "left",
                fontSize: "0.75rem",
                opacity: 0.75,
              }}
            >
              <summary style={{ cursor: "pointer", opacity: 0.8 }}>
                Error details
              </summary>
              <pre
                style={{
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                  background: "rgba(255,255,255,0.06)",
                  padding: "0.75rem",
                  borderRadius: "8px",
                  marginTop: "0.5rem",
                  fontFamily: "monospace",
                }}
              >
                {this.state.errorText}
              </pre>
            </details>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
