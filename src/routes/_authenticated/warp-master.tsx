import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { amIOwner } from "@/lib/admin.functions";
import {
  planWarpMasterCommand,
  executeWarpMasterPlan,
  listWarpMasterLog,
  type WarpMasterProposal,
  type WarpMasterResult,
} from "@/lib/warp-master.functions";

export const Route = createFileRoute("/_authenticated/warp-master")({
  component: WarpMasterPage,
});

// ─── Design tokens ────────────────────────────────────────────────────────
const C = {
  bg: "#FFFFFF",
  surface: "#FFFFFF",
  border: "#F0F0F0",
  borderFocus: "#4338CA",
  accent: "#4338CA",
  accentHover: "#3730A3",
  text: "#0A0A0A",
  muted: "#71717A",
  faint: "#F9F9F9",
  green: { bg: "#F0FDF4", fg: "#15803D", border: "#BBF7D0" },
  amber: { bg: "#FFFBEB", fg: "#B45309", border: "#FDE68A" },
  red: { bg: "#FEF2F2", fg: "#B91C1C", border: "#FECACA" },
  blue: { bg: "#EFF6FF", fg: "#1D4ED8", border: "#BFDBFE" },
  shadow: "0 2px 12px rgba(0,0,0,0.03)",
  shadowMd: "0 4px 24px rgba(0,0,0,0.06)",
};

const RISK = {
  read: { bg: C.green.bg, fg: C.green.fg, border: C.green.border, label: "Read-only" },
  reversible: { bg: C.amber.bg, fg: C.amber.fg, border: C.amber.border, label: "Reversible" },
  destructive: { bg: C.red.bg, fg: C.red.fg, border: C.red.border, label: "Destructive" },
};

const STATUS_BADGE = {
  done: { bg: C.green.bg, fg: C.green.fg, label: "Done" },
  failed: { bg: C.red.bg, fg: C.red.fg, label: "Failed" },
  planned: { bg: "#F5F5F4", fg: "#57534E", label: "Previewed" },
  executing: { bg: C.blue.bg, fg: C.blue.fg, label: "Running" },
};

const SUGGESTIONS = [
  "Show platform stats",
  "List files in src/lib",
  "Run shell: git log --oneline -10",
  "Give jane@example.com 50 credits",
  "Grant admin to jane@example.com",
  "Suspend spammer@example.com — policy abuse",
  "Delete all users with email containing 'test@'",
  "Install package: date-fns",
  "Git commit and push: 'chore: update configs'",
];

// ─── Auth gate ─────────────────────────────────────────────────────────────
function WarpMasterPage() {
  const checkOwner = useServerFn(amIOwner);
  const { data: gate, isLoading } = useQuery({
    queryKey: ["amIOwner"],
    queryFn: () => checkOwner(),
  });

  if (isLoading)
    return (
      <div
        style={{
          minHeight: "100vh",
          background: C.bg,
          display: "grid",
          placeItems: "center",
          color: C.muted,
          fontSize: 14,
          fontFamily: "Inter, system-ui, sans-serif",
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Spinner /> Verifying owner…
        </span>
      </div>
    );

  if (!gate?.isOwner)
    return (
      <div
        style={{
          minHeight: "100vh",
          background: C.bg,
          display: "grid",
          placeItems: "center",
          fontFamily: "Inter, system-ui, sans-serif",
        }}
      >
        <div style={{ textAlign: "center", maxWidth: 320 }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>🔒</div>
          <p style={{ fontSize: 18, fontWeight: 600, color: C.text, margin: 0 }}>Owner-only</p>
          <p style={{ fontSize: 14, color: C.muted, marginTop: 6, lineHeight: 1.6 }}>
            Warp Master is reserved for the platform owner.
          </p>
          <Link
            to="/agent"
            style={{
              display: "inline-block",
              marginTop: 20,
              fontSize: 14,
              color: C.accent,
              textDecoration: "none",
              fontWeight: 500,
            }}
          >
            ← Back to Warp
          </Link>
        </div>
      </div>
    );

  return <WarpMasterConsole />;
}

// ─── Main console ──────────────────────────────────────────────────────────
function WarpMasterConsole() {
  const qc = useQueryClient();
  const [input, setInput] = useState("");
  const [proposal, setProposal] = useState<WarpMasterProposal | null>(null);
  const [last, setLast] = useState<WarpMasterResult | null>(null);
  const [skipConfirm, setSkipConfirm] = useState(false);
  const [activeTab, setActiveTab] = useState<"console" | "log" | "settings">("console");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const planFn = useServerFn(planWarpMasterCommand);
  const execFn = useServerFn(executeWarpMasterPlan);
  const logFn = useServerFn(listWarpMasterLog);
  const { data: log } = useQuery({ queryKey: ["warpMasterLog"], queryFn: () => logFn() });

  const plan = useMutation({
    mutationFn: (command: string) => planFn({ data: { command } }) as Promise<WarpMasterProposal>,
    onSuccess: (p) => {
      setProposal(p);
      setLast(null);
      qc.invalidateQueries({ queryKey: ["warpMasterLog"] });
      // Auto-execute read-only plans
      if (skipConfirm || p.risk === "read") {
        execute.mutate(p);
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const execute = useMutation({
    mutationFn: (p: WarpMasterProposal) =>
      execFn({
        data: { plan: p.plan, command: p.command, confirm: true },
      }) as Promise<WarpMasterResult>,
    onSuccess: (r) => {
      setLast(r);
      setProposal(null);
      setInput("");
      toast[r.ok ? "success" : "error"](r.summary);
      qc.invalidateQueries({ queryKey: ["warpMasterLog"] });
    },
    onError: (e: Error) => {
      toast.error(e.message);
      setProposal(null);
    },
  });

  const busy = plan.isPending || execute.isPending;

  function submit() {
    const cmd = input.trim();
    if (!cmd || busy || proposal) return;
    plan.mutate(cmd);
  }

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 320) + "px";
  }, [input]);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: C.bg,
        color: C.text,
        fontFamily: "Inter, system-ui, sans-serif",
        fontFeatureSettings: '"cv11","ss01"',
      }}
    >
      {/* ── Header ── */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 30,
          background: "rgba(255,255,255,0.92)",
          backdropFilter: "blur(12px)",
          borderBottom: `1px solid ${C.border}`,
        }}
      >
        <div
          style={{
            maxWidth: 960,
            margin: "0 auto",
            padding: "0 clamp(16px,4vw,40px)",
            height: 60,
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          {/* Wordmark */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: `linear-gradient(135deg, ${C.accent}, #7C3AED)`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <path d="M3 9L9 3L15 9L9 15L3 9Z" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
                <circle cx="9" cy="9" r="2" fill="#fff" />
              </svg>
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: "-0.3px", color: C.text, lineHeight: 1 }}>
                Warp Master
              </div>
              <div style={{ fontSize: 11, color: C.muted, lineHeight: 1.2, marginTop: 1 }}>
                Owner console · unrestricted
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div style={{ display: "flex", gap: 2, marginLeft: "auto" }}>
            {(["console", "log", "settings"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setActiveTab(t)}
                style={{
                  padding: "6px 14px",
                  borderRadius: 8,
                  border: "none",
                  background: activeTab === t ? C.faint : "transparent",
                  color: activeTab === t ? C.text : C.muted,
                  fontSize: 13,
                  fontWeight: activeTab === t ? 600 : 400,
                  cursor: "pointer",
                  textTransform: "capitalize",
                }}
              >
                {t}
              </button>
            ))}
          </div>

          <Link
            to="/agent"
            style={{ fontSize: 13, color: C.muted, textDecoration: "none", marginLeft: 8, whiteSpace: "nowrap" }}
          >
            ← Back
          </Link>
        </div>
      </header>

      {/* ── Body ── */}
      <main style={{ maxWidth: 960, margin: "0 auto", padding: "clamp(24px,4vw,48px) clamp(16px,4vw,40px)" }}>
        {activeTab === "console" && (
          <>
            {/* Page heading */}
            <div style={{ marginBottom: 32 }}>
              <h1
                style={{
                  fontSize: "clamp(24px,4vw,36px)",
                  fontWeight: 700,
                  letterSpacing: "-0.5px",
                  color: C.text,
                  margin: 0,
                  lineHeight: 1.2,
                }}
              >
                What would you like to do?
              </h1>
              <p style={{ fontSize: 15, color: C.muted, marginTop: 8, lineHeight: 1.6 }}>
                Type any instruction — read files, run shell commands, manage users, deploy, execute SQL, or modify the codebase.
                Every action is previewed before it runs.
              </p>
            </div>

            {/* ── Command composer ── */}
            <div
              style={{
                background: C.surface,
                border: `1px solid ${C.border}`,
                borderRadius: 16,
                boxShadow: C.shadowMd,
                overflow: "hidden",
                transition: "box-shadow 0.2s",
              }}
            >
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="e.g. 'Add a phone_number column to the users table' or 'Run: git log --oneline -20' or 'Delete test accounts'"
                disabled={busy || !!proposal}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    submit();
                  }
                }}
                onFocus={(e) => {
                  (e.currentTarget.parentElement as HTMLElement).style.boxShadow =
                    `0 0 0 3px rgba(67,56,202,0.12), ${C.shadowMd}`;
                  (e.currentTarget.parentElement as HTMLElement).style.borderColor = C.borderFocus;
                }}
                onBlur={(e) => {
                  (e.currentTarget.parentElement as HTMLElement).style.boxShadow = C.shadowMd;
                  (e.currentTarget.parentElement as HTMLElement).style.borderColor = C.border;
                }}
                style={{
                  width: "100%",
                  minHeight: 120,
                  resize: "none",
                  border: "none",
                  outline: "none",
                  background: "transparent",
                  padding: "20px 24px 0",
                  fontSize: 15,
                  lineHeight: 1.7,
                  color: C.text,
                  boxSizing: "border-box",
                  fontFamily: "inherit",
                  opacity: busy || !!proposal ? 0.5 : 1,
                }}
              />

              {/* Suggestions */}
              <div style={{ padding: "12px 20px", display: "flex", flexWrap: "wrap", gap: 6 }}>
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => setInput(s)}
                    disabled={busy || !!proposal}
                    style={{
                      padding: "4px 12px",
                      borderRadius: 99,
                      border: `1px solid ${C.border}`,
                      background: C.faint,
                      color: C.muted,
                      fontSize: 12,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      opacity: busy || !!proposal ? 0.4 : 1,
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>

              {/* Submit bar */}
              <div
                style={{
                  borderTop: `1px solid ${C.border}`,
                  padding: "12px 20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <span style={{ fontSize: 12, color: C.muted }}>
                  {skipConfirm ? (
                    <span style={{ color: "#B45309" }}>⚡ Skip-confirm mode on</span>
                  ) : (
                    "⌘↵ to preview · every action is previewed before executing"
                  )}
                </span>
                <button
                  onClick={submit}
                  disabled={!input.trim() || busy || !!proposal}
                  style={{
                    padding: "9px 22px",
                    borderRadius: 99,
                    border: "none",
                    background: C.accent,
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: !input.trim() || busy || !!proposal ? "not-allowed" : "pointer",
                    opacity: !input.trim() || busy || !!proposal ? 0.45 : 1,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    transition: "background 0.15s, opacity 0.15s",
                    whiteSpace: "nowrap",
                  }}
                  onMouseEnter={(e) => {
                    if (!busy && !proposal && input.trim())
                      (e.currentTarget as HTMLButtonElement).style.background = C.accentHover;
                  }}
                  onMouseLeave={(e) =>
                    ((e.currentTarget as HTMLButtonElement).style.background = C.accent)
                  }
                >
                  {plan.isPending ? <><Spinner size={14} color="#fff" /> Analyzing…</> : "Preview changes"}
                </button>
              </div>
            </div>

            {/* ── Proposal / diff preview ── */}
            {proposal && (
              <div
                style={{
                  marginTop: 20,
                  background: C.surface,
                  border: `1px solid ${RISK[proposal.risk].border}`,
                  borderRadius: 16,
                  overflow: "hidden",
                  boxShadow: C.shadow,
                }}
              >
                {/* Header row */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "12px 20px",
                    borderBottom: `1px solid ${C.border}`,
                  }}
                >
                  <Badge bg={RISK[proposal.risk].bg} fg={RISK[proposal.risk].fg}>
                    {RISK[proposal.risk].label}
                  </Badge>
                  <span style={{ fontSize: 12, color: C.muted, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    Preview · staged
                  </span>
                  <span style={{ marginLeft: "auto", fontSize: 12, color: C.muted, fontFamily: "monospace" }}>
                    {proposal.plan.action}
                  </span>
                  {execute.isPending && <Spinner size={14} />}
                </div>

                <div style={{ padding: "20px 24px" }}>
                  {/* Summary */}
                  <p style={{ fontSize: 15, color: C.text, margin: 0, lineHeight: 1.6 }}>
                    {proposal.preview}
                  </p>

                  {/* Diff view — show before/after for file writes */}
                  {(proposal.diffBefore !== undefined || proposal.diffAfter !== undefined) && (
                    <div style={{ marginTop: 16 }}>
                      <p style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em", color: C.muted, margin: "0 0 8px" }}>
                        {proposal.diffAfter !== undefined ? "File diff" : "File content"}
                      </p>
                      <div style={{ display: "grid", gridTemplateColumns: proposal.diffAfter !== undefined ? "1fr 1fr" : "1fr", gap: 8 }}>
                        {proposal.diffBefore !== undefined && (
                          <DiffPane label="Before" content={proposal.diffBefore} variant="before" />
                        )}
                        {proposal.diffAfter !== undefined && (
                          <DiffPane label="After" content={proposal.diffAfter} variant="after" />
                        )}
                      </div>
                    </div>
                  )}

                  {/* Plan JSON */}
                  <div style={{ marginTop: 16 }}>
                    <p style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em", color: C.muted, margin: "0 0 8px" }}>
                      Execution plan
                    </p>
                    <pre
                      style={{
                        background: C.faint,
                        border: `1px solid ${C.border}`,
                        borderRadius: 10,
                        padding: "12px 16px",
                        fontSize: 12,
                        lineHeight: 1.6,
                        color: "#374151",
                        overflowX: "auto",
                        margin: 0,
                        fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
                      }}
                    >
                      {JSON.stringify(proposal.plan, null, 2)}
                    </pre>
                  </div>
                </div>

                {/* Action bar */}
                <div
                  style={{
                    borderTop: `1px solid ${C.border}`,
                    padding: "12px 20px",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    background: C.faint,
                  }}
                >
                  <button
                    onClick={() => execute.mutate(proposal)}
                    disabled={execute.isPending}
                    style={{
                      padding: "9px 22px",
                      borderRadius: 99,
                      border: "none",
                      background: proposal.risk === "destructive" ? "#B91C1C" : C.accent,
                      color: "#fff",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: execute.isPending ? "not-allowed" : "pointer",
                      opacity: execute.isPending ? 0.5 : 1,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    {execute.isPending ? <><Spinner size={14} color="#fff" /> Executing…</> : "✓ Yes, execute"}
                  </button>
                  <button
                    onClick={() => setProposal(null)}
                    disabled={execute.isPending}
                    style={{
                      padding: "9px 20px",
                      borderRadius: 99,
                      border: `1px solid ${C.border}`,
                      background: C.surface,
                      color: C.muted,
                      fontSize: 13,
                      fontWeight: 500,
                      cursor: "pointer",
                    }}
                  >
                    Discard
                  </button>
                  <span style={{ marginLeft: "auto", fontSize: 12, color: C.muted }}>
                    No changes applied yet.
                  </span>
                </div>
              </div>
            )}

            {/* ── Last result ── */}
            {last && (
              <ResultCard result={last} />
            )}
          </>
        )}

        {activeTab === "log" && <LogTab log={log ?? []} />}
        {activeTab === "settings" && (
          <SettingsTab skipConfirm={skipConfirm} setSkipConfirm={setSkipConfirm} />
        )}
      </main>
    </div>
  );
}

// ─── Sub-components ────────────────────────────────────────────────────────

function Badge({ bg, fg, children }: { bg: string; fg: string; children: React.ReactNode }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 10px",
        borderRadius: 99,
        background: bg,
        color: fg,
        fontSize: 11,
        fontWeight: 600,
        textTransform: "uppercase",
        letterSpacing: "0.08em",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

function Spinner({ size = 16, color = C.accent }: { size?: number; color?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      style={{ animation: "spin 0.8s linear infinite", flexShrink: 0 }}
    >
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <circle cx="8" cy="8" r="6" stroke={color} strokeWidth="2" strokeOpacity="0.25" fill="none" />
      <path d="M8 2A6 6 0 0 1 14 8" stroke={color} strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function DiffPane({
  label,
  content,
  variant,
}: {
  label: string;
  content: string;
  variant: "before" | "after";
}) {
  return (
    <div
      style={{
        borderRadius: 10,
        border: `1px solid ${variant === "before" ? "#FECACA" : "#BBF7D0"}`,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "6px 12px",
          fontSize: 11,
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          background: variant === "before" ? "#FEF2F2" : "#F0FDF4",
          color: variant === "before" ? "#B91C1C" : "#15803D",
          borderBottom: `1px solid ${variant === "before" ? "#FECACA" : "#BBF7D0"}`,
        }}
      >
        {label}
      </div>
      <pre
        style={{
          margin: 0,
          padding: "12px 14px",
          fontSize: 11.5,
          lineHeight: 1.7,
          fontFamily: "'JetBrains Mono','Fira Code','Cascadia Code',monospace",
          color: "#374151",
          background: "#fff",
          overflowX: "auto",
          maxHeight: 320,
          overflowY: "auto",
          whiteSpace: "pre-wrap",
          wordBreak: "break-all",
        }}
      >
        {content.slice(0, 6000)}{content.length > 6000 ? "\n…(truncated)" : ""}
      </pre>
    </div>
  );
}

function ResultCard({ result }: { result: WarpMasterResult }) {
  return (
    <div
      style={{
        marginTop: 20,
        background: result.ok ? C.green.bg : C.red.bg,
        border: `1px solid ${result.ok ? C.green.border : C.red.border}`,
        borderRadius: 16,
        padding: "20px 24px",
        boxShadow: C.shadow,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 16 }}>{result.ok ? "✓" : "✗"}</span>
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.1em",
            color: result.ok ? C.green.fg : C.red.fg,
          }}
        >
          {result.ok ? "Applied" : "Failed"} · {result.action}
        </span>
      </div>
      <p style={{ fontSize: 14, color: C.text, margin: 0, lineHeight: 1.6 }}>{result.summary}</p>
      {result.output && (
        <pre
          style={{
            marginTop: 12,
            background: "#fff",
            border: `1px solid ${result.ok ? C.green.border : C.red.border}`,
            borderRadius: 10,
            padding: "12px 16px",
            fontSize: 12,
            fontFamily: "'JetBrains Mono','Fira Code',monospace",
            lineHeight: 1.6,
            color: "#374151",
            overflowX: "auto",
            maxHeight: 400,
            overflowY: "auto",
            whiteSpace: "pre-wrap",
            wordBreak: "break-all",
          }}
        >
          {result.output.slice(0, 10000)}
        </pre>
      )}
      {result.data && !result.output && (
        <pre
          style={{
            marginTop: 12,
            background: "#fff",
            border: `1px solid ${result.ok ? C.green.border : C.red.border}`,
            borderRadius: 10,
            padding: "12px 16px",
            fontSize: 12,
            fontFamily: "'JetBrains Mono','Fira Code',monospace",
            lineHeight: 1.6,
            color: "#374151",
            overflowX: "auto",
          }}
        >
          {JSON.stringify(result.data, null, 2)}
        </pre>
      )}
    </div>
  );
}

function LogTab({ log }: { log: Record<string, unknown>[] }) {
  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "clamp(20px,3vw,28px)", fontWeight: 700, letterSpacing: "-0.3px", margin: 0, color: C.text }}>
          Audit log
        </h2>
        <p style={{ fontSize: 14, color: C.muted, marginTop: 6, lineHeight: 1.6 }}>
          Complete, permanent record of every Warp Master command. Nothing is ever deleted from this log.
        </p>
      </div>

      <div
        style={{
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 16,
          overflow: "hidden",
          boxShadow: C.shadow,
        }}
      >
        {log.length === 0 ? (
          <p style={{ padding: "48px 24px", textAlign: "center", color: C.muted, fontSize: 14 }}>
            No commands yet. Your complete command history will appear here.
          </p>
        ) : (
          <div>
            {log.map((l) => {
              const cs = l.change_summary as
                | { stage?: string; action?: string; summary?: string; preview?: string; risk?: string; output?: string }
                | null;
              const status = (l.status ?? cs?.stage ?? "planned") as string;
              const badge = STATUS_BADGE[status as keyof typeof STATUS_BADGE] ?? STATUS_BADGE.planned;
              return (
                <div
                  key={l.id as string}
                  style={{
                    padding: "16px 24px",
                    borderBottom: `1px solid ${C.border}`,
                    display: "flex",
                    gap: 14,
                    alignItems: "flex-start",
                    transition: "background 0.1s",
                  }}
                  onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = C.faint)}
                  onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "")}
                >
                  <div style={{ paddingTop: 2, flexShrink: 0 }}>
                    <Badge bg={badge.bg} fg={badge.fg}>{badge.label}</Badge>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: 14, color: C.text, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {l.command as string}
                    </p>
                    {(cs?.summary || cs?.preview) && (
                      <p style={{ margin: "4px 0 0", fontSize: 12.5, color: C.muted, lineHeight: 1.5 }}>
                        → {cs.summary ?? cs.preview}
                      </p>
                    )}
                    {cs?.output && (
                      <pre style={{ margin: "8px 0 0", background: C.faint, border: `1px solid ${C.border}`, borderRadius: 8, padding: "8px 12px", fontSize: 11, fontFamily: "monospace", color: "#374151", maxHeight: 120, overflowY: "auto", whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
                        {(cs.output as string).slice(0, 1000)}
                      </pre>
                    )}
                  </div>
                  <div style={{ flexShrink: 0, fontSize: 12, color: C.muted, whiteSpace: "nowrap" }}>
                    {new Date(l.created_at as string).toLocaleString()}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function SettingsTab({
  skipConfirm,
  setSkipConfirm,
}: {
  skipConfirm: boolean;
  setSkipConfirm: (v: boolean) => void;
}) {
  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: "clamp(20px,3vw,28px)", fontWeight: 700, letterSpacing: "-0.3px", margin: 0, color: C.text }}>
          Settings
        </h2>
        <p style={{ fontSize: 14, color: C.muted, marginTop: 6, lineHeight: 1.6 }}>
          Session-scoped configuration. Resets when you close the tab.
        </p>
      </div>

      <div
        style={{
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 16,
          overflow: "hidden",
          boxShadow: C.shadow,
        }}
      >
        {/* Skip confirmation */}
        <div
          style={{
            padding: "20px 24px",
            display: "flex",
            alignItems: "center",
            gap: 16,
            borderBottom: `1px solid ${C.border}`,
          }}
        >
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: C.text }}>Skip confirmation step</p>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
              Execute all commands immediately without the preview/confirm step. Use with care — destructive
              actions cannot be undone.
            </p>
          </div>
          <Toggle value={skipConfirm} onChange={setSkipConfirm} />
        </div>

        {/* Protected boundary info */}
        <div style={{ padding: "20px 24px" }}>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: C.text }}>Protected boundary</p>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
            Warp Master cannot modify the owner authentication files (
            <code style={{ fontSize: 12, background: C.faint, padding: "1px 6px", borderRadius: 4 }}>
              src/lib/warp-master.functions.ts
            </code>
            {", "}
            <code style={{ fontSize: 12, background: C.faint, padding: "1px 6px", borderRadius: 4 }}>
              src/lib/admin.functions.ts
            </code>
            ). This prevents accidental self-lockout. All other files and systems are fully accessible.
          </p>
        </div>
      </div>

      {/* Key info */}
      <div style={{ marginTop: 20, background: C.blue.bg, border: `1px solid ${C.blue.border}`, borderRadius: 16, padding: "20px 24px" }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: C.blue.fg }}>🔑 Gemini API key</p>
        <p style={{ margin: "6px 0 0", fontSize: 13, color: C.blue.fg, lineHeight: 1.6, opacity: 0.9 }}>
          Warp Master reads <code style={{ background: "rgba(29,78,216,0.08)", padding: "1px 6px", borderRadius: 4 }}>GEMINI_API_KEY</code> from Replit Secrets to power command parsing.
          If it's not set, commands fall back to the Lovable AI gateway. Add it in the Secrets panel (padlock icon) as{" "}
          <strong>GEMINI_API_KEY</strong>.
        </p>
      </div>
    </div>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      style={{
        width: 44,
        height: 24,
        borderRadius: 99,
        background: value ? C.accent : "#D1D5DB",
        border: "none",
        cursor: "pointer",
        position: "relative",
        transition: "background 0.2s",
        flexShrink: 0,
        padding: 0,
      }}
    >
      <span
        style={{
          display: "block",
          width: 18,
          height: 18,
          borderRadius: "50%",
          background: "#fff",
          position: "absolute",
          top: 3,
          left: value ? 23 : 3,
          transition: "left 0.2s",
          boxShadow: "0 1px 4px rgba(0,0,0,0.2)",
        }}
      />
    </button>
  );
}
