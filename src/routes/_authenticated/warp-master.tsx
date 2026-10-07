import { createFileRoute, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState, useCallback } from "react";
import {
  ArrowUp, CheckCircle2, ChevronDown, ChevronRight, Circle,
  ClipboardList, Code2, Loader2, ShieldAlert, ShieldCheck, Terminal,
  Trash2, XCircle, Zap, AlertTriangle,
} from "lucide-react";
import {
  executeWarpMasterPlan,
  planWarpMasterCommand,
  warpMasterConversation,
  type WarpMasterProposal,
} from "@/lib/warp-master.functions";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/warp-master")({
  head: () => ({ meta: [{ title: "Black Whole Master" }] }),
  beforeLoad: async () => {
    // Hide the admin surface entirely from ordinary users. Execution is
    // already owner-gated server-side (assertOwner in the server fns); this
    // route-level check stops the console UI from even rendering for
    // non-owner accounts, closing the recon window flagged in the security
    // audit. Client-side only — never a security boundary on its own.
    const {
      data: { user },
    } = await supabase.auth.getUser();
    // Unauthenticated visitors never get here — the _authenticated layout
    // already redirects them to /auth beforeLoad.
    if (!user) throw redirect({ to: "/dashboard" });
    const { data: role } = await supabase.rpc("staff_role", { _user_id: user.id });
    const rank: Record<string, number> = { moderator: 1, admin: 2, super_admin: 3, owner: 4 };
    if (!role || (rank[role] ?? 0) < rank.super_admin) {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: WarpMasterPage,
});

// ─── Types ────────────────────────────────────────────────────────────────────

type ThinkStep = { label: string; done: boolean };
type MessageRole = "user" | "assistant";

interface BaseMessage {
  id: string;
  role: MessageRole;
  ts: number;
}
interface TextMessage extends BaseMessage {
  kind: "text";
  text: string;
}
interface ThinkMessage extends BaseMessage {
  kind: "thinking";
  steps: ThinkStep[];
}
interface ProposalMessage extends BaseMessage {
  kind: "proposal";
  proposal: WarpMasterProposal;
  confirmed: boolean | null;
}
interface ResultMessage extends BaseMessage {
  kind: "result";
  ok: boolean;
  text: string;
  raw?: unknown;
}

type ChatMessage = TextMessage | ThinkMessage | ProposalMessage | ResultMessage;

// ─── Constants ────────────────────────────────────────────────────────────────

const THINK_STEPS = [
  "Reading your request…",
  "Scanning codebase context…",
  "Selecting execution action…",
  "Building plan parameters…",
  "Assessing risk level…",
  "Preparing proposal…",
];

const RISK_META: Record<string, { label: string; color: string; bg: string; icon: typeof ShieldCheck }> = {
  read:     { label: "Read-only",   color: "#10B981", bg: "rgba(16,185,129,0.1)",  icon: ShieldCheck },
  low:      { label: "Low risk",    color: "#F59E0B", bg: "rgba(245,158,11,0.1)",  icon: ShieldCheck },
  moderate: { label: "Moderate",    color: "#F97316", bg: "rgba(249,115,22,0.1)",  icon: ShieldAlert },
  high:     { label: "High risk",   color: "#EF4444", bg: "rgba(239,68,68,0.1)",   icon: ShieldAlert },
  critical: { label: "Critical",    color: "#DC2626", bg: "rgba(220,38,38,0.12)",  icon: ShieldAlert },
};

const AUTO_EXECUTE_RISKS = new Set(["read"]);

function uid() { return Math.random().toString(36).slice(2, 10); }

// ─── Dark Background ──────────────────────────────────────────────────────────

function DarkBg() {
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden" style={{ background: "#060912" }}>
      <div style={{ position: "absolute", inset: 0, borderRadius: "50%", width: "60vw", height: "60vw", top: "-20%", left: "-10%", background: "radial-gradient(circle, rgba(99,102,241,0.22) 0%, transparent 65%)", filter: "blur(60px)" }} />
      <div style={{ position: "absolute", width: "50vw", height: "50vw", top: "-10%", right: "-5%", background: "radial-gradient(circle, rgba(139,92,246,0.18) 0%, transparent 65%)", filter: "blur(80px)" }} />
      <div style={{ position: "absolute", inset: 0, backgroundImage: "linear-gradient(rgba(255,255,255,0.016) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.016) 1px, transparent 1px)", backgroundSize: "72px 72px" }} />
    </div>
  );
}

// ─── Thinking Animation ───────────────────────────────────────────────────────

function ThinkingBubble({ steps }: { steps: ThinkStep[] }) {
  return (
    <div className="relative flex max-w-[520px] flex-col gap-1.5 overflow-hidden rounded-2xl rounded-tl-sm px-5 py-4" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
      <div className="absolute inset-x-0 top-0 h-px" style={{ background: "linear-gradient(90deg, transparent, rgba(129,140,248,0.75), transparent)" }} />
      <div className="mb-2.5 flex items-center gap-2.5">
        <div className="relative flex h-7 w-7 items-center justify-center">
          <span
            className="absolute inset-0 rounded-full opacity-70"
            style={{ background: "conic-gradient(from 0deg, transparent, #6366F1, #8B5CF6, transparent)", animation: "bw-orbit-spin 1.5s linear infinite" }}
          />
          <span className="h-3.5 w-3.5 rounded-full" style={{ background: "linear-gradient(135deg, #6366F1, #8B5CF6)", boxShadow: "0 0 12px rgba(99,102,241,0.9)" }} />
        </div>
        <span
          className="bg-gradient-to-r from-indigo-300 via-violet-300 to-indigo-300 bg-clip-text text-[11px] font-bold uppercase tracking-[0.2em] text-transparent"
        >
          Thinking
        </span>
        <span className="ml-auto flex items-center gap-1" aria-hidden>
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="h-1 w-1 rounded-full bg-indigo-400"
              animate={{ opacity: [0.25, 1, 0.25], y: [0, -2, 0] }}
              transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.18, ease: "easeInOut" }}
            />
          ))}
        </span>
      </div>
      {steps.map((step, i) => {
        // find last not-done index without findLastIndex (ES2023)
        let activeIdx = -1;
        for (let k = steps.length - 1; k >= 0; k--) { if (!steps[k].done) { activeIdx = k; break; } }
        return (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: step.done ? 1 : i === activeIdx ? 0.8 : 0.3, x: 0 }}
            transition={{ duration: 0.3, delay: i * 0.04 }}
            className="flex items-center gap-2.5 text-sm"
          >
            {step.done ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            ) : i === activeIdx ? (
              <span className="relative flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                <span className="absolute inset-0 rounded-full" style={{ background: "conic-gradient(from 0deg, transparent, #6366F1, transparent)", animation: "bw-orbit-spin 1.1s linear infinite" }} />
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
              </span>
            ) : (
              <Circle className="h-3.5 w-3.5 shrink-0 text-white/15" />
            )}
            <span style={{ color: step.done ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.35)" }}>
              {step.label}
            </span>
          </motion.div>
        );
      })}
    </div>
  );
}

// ─── Proposal Card ────────────────────────────────────────────────────────────

function ProposalCard({
  proposal,
  confirmed,
  onConfirm,
  onSkip,
  autoRunning,
}: {
  proposal: WarpMasterProposal;
  confirmed: boolean | null;
  onConfirm: () => void;
  onSkip: () => void;
  autoRunning: boolean;
}) {
  const risk = RISK_META[proposal.risk] ?? RISK_META.moderate;
  const RiskIcon = risk.icon;
  const [showDiff, setShowDiff] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className="flex max-w-[560px] flex-col rounded-2xl rounded-tl-sm overflow-hidden"
      style={{ border: "1px solid rgba(255,255,255,0.09)", background: "rgba(255,255,255,0.04)" }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3" style={{ borderColor: "rgba(255,255,255,0.07)" }}>
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-white/50" />
          <span className="text-sm font-semibold text-white/80">Proposed Action</span>
        </div>
        <span
          className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
          style={{ background: risk.bg, color: risk.color }}
        >
          <RiskIcon className="h-3 w-3" /> {risk.label}
        </span>
      </div>

      {/* Body */}
      <div className="flex flex-col gap-3 p-4">
        {/* Action + Preview */}
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: "rgba(99,102,241,0.15)" }}>
            <Terminal className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="flex-1 min-w-0">
            <code className="block rounded-lg px-3 py-2 font-mono text-xs text-white/80 break-all" style={{ background: "rgba(0,0,0,0.35)", border: "1px solid rgba(255,255,255,0.06)" }}>
              {proposal.plan.action}
              {(proposal.plan.file_path ?? proposal.plan.target_email) ? ` → ${proposal.plan.file_path ?? proposal.plan.target_email}` : ""}
            </code>
            <p className="mt-2 text-sm leading-relaxed text-white/55">{proposal.preview}</p>
          </div>
        </div>

        {/* Params — show non-null plan fields */}
        {(() => {
          const planEntries = Object.entries(proposal.plan).filter(([k, v]) => k !== "action" && v != null) as [string, string | number][];
          if (planEntries.length === 0) return null;
          return (
            <div className="rounded-xl p-3" style={{ background: "rgba(0,0,0,0.25)", border: "1px solid rgba(255,255,255,0.06)" }}>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/30">Parameters</p>
              {planEntries.slice(0, 6).map(([k, v]) => (
                <div key={k} className="flex items-start gap-2 py-0.5 text-xs">
                  <span className="min-w-[80px] shrink-0 font-mono text-indigo-400/80">{k}</span>
                  <span className="truncate text-white/50">{String(v).slice(0, 80)}{String(v).length > 80 ? "…" : ""}</span>
                </div>
              ))}
            </div>
          );
        })()}

        {/* Diff preview toggle */}
        {proposal.diffBefore && (
          <div>
            <button onClick={() => setShowDiff((p) => !p)} className="flex items-center gap-1.5 text-xs text-white/40 hover:text-white/60 transition-colors">
              <Code2 className="h-3.5 w-3.5" />
              {showDiff ? "Hide" : "Show"} diff preview
              <ChevronDown className={`h-3 w-3 transition-transform ${showDiff ? "rotate-180" : ""}`} />
            </button>
            <AnimatePresence>
              {showDiff && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden mt-2">
                  <div className="rounded-xl overflow-hidden font-mono text-[11px]" style={{ border: "1px solid rgba(255,255,255,0.07)" }}>
                    {proposal.diffBefore?.split("\n").map((l, i) => (
                      <div key={`b${i}`} className="px-3 py-0.5 text-red-400/70 bg-red-950/20">-{l}</div>
                    ))}
                    {proposal.diffAfter?.split("\n").map((l, i) => (
                      <div key={`a${i}`} className="px-3 py-0.5 text-emerald-400/70 bg-emerald-950/20">+{l}</div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center gap-2 border-t px-4 py-3" style={{ borderColor: "rgba(255,255,255,0.07)" }}>
        {confirmed === null ? (
          autoRunning ? (
            <div className="flex items-center gap-2 text-sm text-white/50">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
              Auto-executing (read-only)…
            </div>
          ) : (
            <>
              <button
                onClick={onConfirm}
                className="flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold text-white transition-all hover:scale-105"
                style={{ background: "linear-gradient(135deg, #6366F1, #8B5CF6)" }}
              >
                <CheckCircle2 className="h-4 w-4" /> Execute
              </button>
              <button
                onClick={onSkip}
                className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm text-white/50 transition-colors hover:text-white/80"
                style={{ border: "1px solid rgba(255,255,255,0.1)" }}
              >
                <XCircle className="h-4 w-4" /> Cancel
              </button>
            </>
          )
        ) : confirmed ? (
          <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 className="h-4 w-4" /> Executed</span>
        ) : (
          <span className="flex items-center gap-1.5 text-sm text-white/40"><XCircle className="h-4 w-4" /> Cancelled</span>
        )}
      </div>
    </motion.div>
  );
}

// ─── Result Card ──────────────────────────────────────────────────────────────

function ResultCard({ ok, text }: { ok: boolean; text: string }) {
  const [expanded, setExpanded] = useState(false);
  const preview = text.slice(0, 300);
  const hasMore = text.length > 300;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex max-w-[540px] flex-col rounded-2xl rounded-tl-sm overflow-hidden"
      style={{ background: ok ? "rgba(16,185,129,0.07)" : "rgba(239,68,68,0.07)", border: `1px solid ${ok ? "rgba(16,185,129,0.18)" : "rgba(239,68,68,0.18)"}` }}
    >
      <div className="flex items-center gap-2 px-4 py-3 border-b" style={{ borderColor: ok ? "rgba(16,185,129,0.12)" : "rgba(239,68,68,0.12)" }}>
        {ok ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <AlertTriangle className="h-4 w-4 text-red-400" />}
        <span className={`text-sm font-semibold ${ok ? "text-emerald-400" : "text-red-400"}`}>
          {ok ? "Execution successful" : "Execution failed"}
        </span>
      </div>
      <div className="px-4 py-3">
        <pre className="whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-white/65">
          {expanded ? text : preview}
          {hasMore && !expanded && "…"}
        </pre>
        {hasMore && (
          <button onClick={() => setExpanded((p) => !p)} className="mt-2 flex items-center gap-1 text-xs text-white/40 hover:text-white/70 transition-colors">
            {expanded ? "Show less" : "Show full output"} <ChevronDown className={`h-3 w-3 transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>
    </motion.div>
  );
}

// ─── Message Renderer ─────────────────────────────────────────────────────────

function MessageBubble({
  msg,
  onConfirm,
  onSkip,
  autoRunning,
}: {
  msg: ChatMessage;
  onConfirm?: () => void;
  onSkip?: () => void;
  autoRunning?: boolean;
}) {
  if (msg.role === "user") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="flex justify-end"
      >
        <div className="max-w-[480px] rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed text-white/90" style={{ background: "linear-gradient(135deg, #6366F1, #8B5CF6)" }}>
          {msg.kind === "text" ? msg.text : ""}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-start gap-3"
    >
      {/* Avatar */}
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: "linear-gradient(135deg, #6366F1, #8B5CF6)" }}>
        <Zap className="h-4 w-4 text-white" />
      </div>

      <div className="flex-1 min-w-0">
        {msg.kind === "text" && (
          <div className="max-w-[520px] rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed text-white/80" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)" }}>
            {msg.text}
          </div>
        )}

        {msg.kind === "thinking" && (
          <ThinkingBubble steps={msg.steps} />
        )}

        {msg.kind === "proposal" && (
          <ProposalCard
            proposal={msg.proposal}
            confirmed={msg.confirmed}
            onConfirm={onConfirm ?? (() => {})}
            onSkip={onSkip ?? (() => {})}
            autoRunning={autoRunning ?? false}
          />
        )}

        {msg.kind === "result" && (
          <ResultCard ok={msg.ok} text={msg.text} />
        )}
      </div>
    </motion.div>
  );
}

// ─── Input Bar ────────────────────────────────────────────────────────────────

function ChatInput({
  value,
  onChange,
  onSubmit,
  busy,
  placeholder = "What would you like Black Whole Master to do?",
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  busy: boolean;
  placeholder?: string;
}) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const el = taRef.current;
    if (el) { el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight, 160) + "px"; }
  }, [value]);

  return (
    <motion.div
      animate={{
        boxShadow: focused
          ? "0 0 0 2px rgba(99,102,241,0.5), 0 8px 60px rgba(99,102,241,0.18)"
          : "0 0 0 1px rgba(255,255,255,0.08), 0 4px 24px rgba(0,0,0,0.4)",
      }}
      transition={{ duration: 0.18 }}
      className="flex items-end gap-3 rounded-2xl px-4 py-3"
      style={{ background: "rgba(255,255,255,0.04)", backdropFilter: "blur(20px)" }}
    >
      <textarea
        ref={taRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSubmit(); } }}
        rows={1}
        placeholder={placeholder}
        disabled={busy}
        className="max-h-[160px] min-h-[1.5rem] flex-1 resize-none bg-transparent text-[15px] leading-normal text-white/85 outline-none placeholder:text-white/30"
      />
      <button
        onClick={onSubmit}
        disabled={!value.trim() || busy}
        className="mb-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full text-white shadow-lg transition-all hover:scale-105 disabled:scale-100 disabled:opacity-30"
        style={{ background: "linear-gradient(135deg, #6366F1, #8B5CF6)" }}
        aria-label="Send"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
      </button>
    </motion.div>
  );
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────

function WarpMasterPage() {
  const { user } = useAuth();
  const parse = useServerFn(planWarpMasterCommand);
  const execute = useServerFn(executeWarpMasterPlan);
  const converse = useServerFn(warpMasterConversation);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingProposalId, setPendingProposalId] = useState<string | null>(null);
  const [autoRunningId, setAutoRunningId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const historyForConverse = messages
    .filter((m) => m.kind === "text")
    .slice(-16)
    .map((m) => ({ role: m.role, text: (m as TextMessage).text }));

  function scrollToBottom() {
    setTimeout(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }), 60);
  }

  function addMessage(msg: ChatMessage) {
    setMessages((p) => [...p, msg]);
    scrollToBottom();
  }

  function updateMessage(id: string, updater: (m: ChatMessage) => ChatMessage) {
    setMessages((p) => p.map((m) => (m.id === id ? updater(m) : m)));
  }

  // Advance think steps with animation
  async function runThinkAnimation(msgId: string, steps: string[]) {
    const state: ThinkStep[] = steps.map((label) => ({ label, done: false }));
    updateMessage(msgId, (m) => ({ ...m, kind: "thinking", steps: [...state] } as ThinkMessage));
    for (let i = 0; i < state.length; i++) {
      await new Promise<void>((r) => setTimeout(r, 420 + Math.random() * 200));
      state[i].done = true;
      updateMessage(msgId, (m) => ({ ...m, kind: "thinking", steps: [...state] } as ThinkMessage));
      scrollToBottom();
    }
  }

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setBusy(true);

    // User message
    const userMsgId = uid();
    addMessage({ id: userMsgId, kind: "text", role: "user", text, ts: Date.now() });

    // Thinking placeholder
    const thinkId = uid();
    addMessage({ id: thinkId, kind: "thinking", role: "assistant", steps: THINK_STEPS.map((l) => ({ label: l, done: false })), ts: Date.now() });

    try {
      // Run think animation + server call in parallel
      const [, conversationResult] = await Promise.all([
        runThinkAnimation(thinkId, THINK_STEPS),
        converse({ data: { message: text, history: historyForConverse } }),
      ]);

      // If it's a pure conversation, skip the proposal flow
      if (!conversationResult.isCommand) {
        updateMessage(thinkId, () => ({
          id: thinkId, kind: "text", role: "assistant",
          text: conversationResult.reply || "Got it. What else would you like to do?",
          ts: Date.now(),
        }));
        setBusy(false);
        scrollToBottom();
        return;
      }

      // ── It's a command — parse it ────────────────────────────────────────
      let proposal: WarpMasterProposal;
      try {
        proposal = await parse({ data: { command: text } });
      } catch (err) {
        updateMessage(thinkId, () => ({
          id: thinkId, kind: "text", role: "assistant",
          text: `I couldn't parse that as a command: ${err instanceof Error ? err.message : "unknown error"}`,
          ts: Date.now(),
        }));
        setBusy(false);
        return;
      }

      // Replace thinking with proposal
      const propId = uid();
      updateMessage(thinkId, () => ({
        id: thinkId, kind: "text", role: "assistant",
        text: `Here's what I'll do for "${text.slice(0, 40)}${text.length > 40 ? "…" : ""}":`,
        ts: Date.now(),
      }));
      addMessage({ id: propId, kind: "proposal", role: "assistant", proposal, confirmed: null, ts: Date.now() });

      // Auto-execute read-only
      if (AUTO_EXECUTE_RISKS.has(proposal.risk)) {
        setAutoRunningId(propId);
        setBusy(true);
        try {
          const result = await execute({ data: { plan: proposal.plan, command: proposal.command, confirm: true } });
          updateMessage(propId, (m) => ({ ...m, confirmed: true }));
          setAutoRunningId(null);
          const resultId = uid();
          addMessage({ id: resultId, kind: "result", role: "assistant", ok: result.ok, text: result.output ?? result.summary, ts: Date.now() });
          if (result.ok) {
            const summaryId = uid();
            addMessage({ id: summaryId, kind: "text", role: "assistant", text: result.summary ?? "Done — let me know what's next.", ts: Date.now() });
          }
        } catch (err) {
          setAutoRunningId(null);
          addMessage({ id: uid(), kind: "result", role: "assistant", ok: false, text: err instanceof Error ? err.message : "Execution failed", ts: Date.now() });
        }
        setPendingProposalId(null);
        setBusy(false);
      } else {
        setPendingProposalId(propId);
        setBusy(false);
      }
    } catch (err) {
      updateMessage(thinkId, () => ({
        id: thinkId, kind: "text", role: "assistant",
        text: `Error: ${err instanceof Error ? err.message : "Something went wrong"}`,
        ts: Date.now(),
      }));
      setBusy(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, busy, messages]);

  async function confirmProposal(propId: string) {
    const propMsg = messages.find((m) => m.id === propId) as ProposalMessage | undefined;
    if (!propMsg || propMsg.kind !== "proposal") return;
    setBusy(true);
    setPendingProposalId(null);
    try {
      const result = await execute({ data: { plan: propMsg.proposal.plan, command: propMsg.proposal.command, confirm: true } });
      updateMessage(propId, (m) => ({ ...m, confirmed: true }));
      addMessage({ id: uid(), kind: "result", role: "assistant", ok: result.ok, text: result.output ?? result.summary, ts: Date.now() });
      if (result.ok && result.summary) {
        addMessage({ id: uid(), kind: "text", role: "assistant", text: result.summary, ts: Date.now() });
      }
    } catch (err) {
      updateMessage(propId, (m) => ({ ...m, confirmed: true }));
      addMessage({ id: uid(), kind: "result", role: "assistant", ok: false, text: err instanceof Error ? err.message : "Execution failed", ts: Date.now() });
    }
    setBusy(false);
  }

  function skipProposal(propId: string) {
    updateMessage(propId, (m) => ({ ...m, confirmed: false }));
    setPendingProposalId(null);
    addMessage({ id: uid(), kind: "text", role: "assistant", text: "Understood — action cancelled. What would you like to do instead?", ts: Date.now() });
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden" style={{ background: "#060912", color: "white" }}>
      <DarkBg />

      {/* ── Header ───────────────────────────────────────────────────────── */}
      <header className="relative z-20 flex items-center justify-between border-b px-6 py-4" style={{ borderColor: "rgba(255,255,255,0.07)", background: "rgba(6,9,18,0.85)", backdropFilter: "blur(20px)" }}>
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: "linear-gradient(135deg, #6366F1, #8B5CF6)" }}>
            <Zap className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white leading-tight">Black Whole Master</h1>
            <p className="text-[11px] text-white/40">Unrestricted platform control</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium" style={{ background: "rgba(16,185,129,0.12)", color: "#34D399", border: "1px solid rgba(16,185,129,0.2)" }}>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Live
          </span>
          {messages.length > 0 && (
            <button
              onClick={() => { setMessages([]); setPendingProposalId(null); setAutoRunningId(null); }}
              title="Clear conversation"
              className="grid h-8 w-8 place-items-center rounded-full text-white/30 transition-colors hover:bg-white/8 hover:text-white/60"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* ── Thread ───────────────────────────────────────────────────────── */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6 sm:px-8" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.1) transparent" }}>
        <div className="mx-auto flex max-w-3xl flex-col gap-5">

          {/* Empty state */}
          {messages.length === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7 }}
              className="flex flex-col items-center justify-center py-20 text-center"
            >
              <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl" style={{ background: "linear-gradient(135deg, #6366F1, #8B5CF6)", boxShadow: "0 0 60px rgba(99,102,241,0.35)" }}>
                <Zap className="h-8 w-8 text-white" />
              </div>
              <h2 className="mb-2 text-2xl font-bold text-white">Black Whole Master</h2>
              <p className="mb-8 max-w-md text-sm leading-relaxed text-white/45">
                I have full access to your platform — files, shell, database, git, users, and packages.
                Describe what you need and I'll get it done.
              </p>
              <div className="flex flex-col gap-2 w-full max-w-sm">
                {[
                  "Show me the platform stats",
                  "List all files in src/routes",
                  "What's the current git status?",
                  "How many users do we have?",
                ].map((q) => (
                  <button
                    key={q}
                    onClick={() => { setInput(q); }}
                    className="flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-sm text-white/60 transition-all hover:text-white/90"
                    style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)" }}
                  >
                    {q}
                    <ChevronRight className="h-4 w-4 shrink-0 text-white/20" />
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {/* Messages */}
          {messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              msg={msg}
              onConfirm={pendingProposalId === msg.id ? () => confirmProposal(msg.id) : undefined}
              onSkip={pendingProposalId === msg.id ? () => skipProposal(msg.id) : undefined}
              autoRunning={autoRunningId === msg.id}
            />
          ))}
        </div>
      </div>

      {/* ── Input ────────────────────────────────────────────────────────── */}
      <div className="relative z-20 border-t px-4 pb-5 pt-4 sm:px-8" style={{ borderColor: "rgba(255,255,255,0.07)", background: "rgba(6,9,18,0.7)", backdropFilter: "blur(20px)" }}>
        <div className="mx-auto max-w-3xl">
          <ChatInput
            value={input}
            onChange={setInput}
            onSubmit={handleSend}
            busy={busy}
          />
          <p className="mt-2 text-center text-[11px] text-white/25">
            Black Whole Master has unrestricted platform access · owner-only · changes are irreversible
          </p>
        </div>
      </div>
    </div>
  );
}
