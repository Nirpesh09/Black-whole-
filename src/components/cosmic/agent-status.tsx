/**
 * AgentStatus — Lovable-exact 4-phase thinking/working animation.
 *
 * Phase 1 (thinking):  Soft breathing amber glow. No text. No box. No spinner.
 * Phase 2 (working):   Plan sentence streams in word-by-word, plain text, no box.
 * Phase 3 (working):   After sentence finishes, ONE small box fades in. Current
 *                      file types character-by-character with shimmer. When file
 *                      advances, same box clears and re-types. Checkmark on done.
 * Phase 4 (done):      1.5 s after last checkmark → collapses to "✓ Done · N steps"
 *                      pill. Pill is clickable to expand history.
 *
 * STRICT: no spinner icons, no fake placeholder text. Every word shown is real
 * data from the backend (planSentence = real Gemini output, currentFile = real
 * file from actual plan.files array).
 */

import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp } from "lucide-react";

// ─── Reduced-motion hook ──────────────────────────────────────────────────────

function usePrefersReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setR(mq.matches);
    const h = (e: MediaQueryListEvent) => setR(e.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  return r;
}

// ─── Phase 1: Breathing Glow ─────────────────────────────────────────────────
// ONLY element shown during thinking. No text. No box.

function BreathingGlow({ reduced }: { reduced: boolean }) {
  return (
    <motion.div
      key="breathing-glow"
      initial={{ opacity: 0 }}
      animate={reduced ? { opacity: 0.4 } : { opacity: [0.25, 0.6, 0.25] }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
      transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
      style={{
        width: 64,
        height: 32,
        borderRadius: "50%",
        background:
          "radial-gradient(ellipse at center, rgba(251,191,36,0.55) 0%, rgba(251,191,36,0.18) 55%, transparent 100%)",
        filter: "blur(16px)",
        // Positioned inline so it sits at avatar-level in the chat
      }}
      aria-label="Thinking…"
    />
  );
}

// ─── Phase 2: Word-by-word sentence stream ────────────────────────────────────
// Plain text. No border. No background. Font 14px #6B6B6B.

function WordStream({
  text,
  onDone,
  reduced,
}: {
  text: string;
  onDone?: () => void;
  reduced: boolean;
}) {
  const words = text.trim().split(/\s+/);
  const [count, setCount] = useState(reduced ? words.length : 0);
  const doneFired = useRef(false);

  useEffect(() => {
    if (reduced) {
      setCount(words.length);
      if (!doneFired.current) {
        doneFired.current = true;
        onDone?.();
      }
      return;
    }
    doneFired.current = false;
    setCount(0);
    let i = 0;
    const id = setInterval(() => {
      i++;
      setCount(i);
      if (i >= words.length) {
        clearInterval(id);
        if (!doneFired.current) {
          doneFired.current = true;
          setTimeout(() => onDone?.(), 300);
        }
      }
    }, 85);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, reduced]);

  return (
    <motion.p
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      style={{ fontSize: 14, color: "#6B6B6B", lineHeight: 1.6, maxWidth: 480, margin: 0 }}
    >
      {words.slice(0, count).join(" ")}
    </motion.p>
  );
}

// ─── Character-by-character typer ────────────────────────────────────────────

function CharacterTyper({
  text,
  onDone,
  reduced,
}: {
  text: string;
  onDone?: () => void;
  reduced: boolean;
}) {
  const [typed, setTyped] = useState(reduced ? text : "");
  const doneFiredRef = useRef(false);

  useEffect(() => {
    doneFiredRef.current = false;
    if (reduced) {
      setTyped(text);
      doneFiredRef.current = true;
      onDone?.();
      return;
    }
    setTyped("");
    let i = 0;
    const id = setInterval(() => {
      i++;
      setTyped(text.slice(0, i));
      if (i >= text.length) {
        clearInterval(id);
        if (!doneFiredRef.current) {
          doneFiredRef.current = true;
          onDone?.();
        }
      }
    }, 27);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, reduced]);

  const done = typed.length >= text.length;

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
        fontSize: 13,
        color: "#0A0A0A",
      }}
    >
      <span>
        {typed}
        {!done && (
          <motion.span
            animate={{ opacity: [1, 0] }}
            transition={{ duration: 0.5, repeat: Infinity }}
            style={{
              display: "inline-block",
              width: "0.5ch",
              height: "0.85em",
              background: "#6B6B6B",
              marginLeft: 1,
              verticalAlign: "text-bottom",
              borderRadius: 1,
            }}
          />
        )}
      </span>

      <AnimatePresence>
        {done && (
          <motion.span
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 22 }}
            style={{ color: "#10B981", display: "flex", alignItems: "center", flexShrink: 0 }}
          >
            <Check size={12} strokeWidth={2.5} />
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

// ─── Status box with shimmer ──────────────────────────────────────────────────
// ONE box, never stacking. Text clears + re-types when currentFile changes.

function StatusBox({
  text,
  isWorking,
  reduced,
}: {
  text: string;
  isWorking: boolean;
  reduced: boolean;
}) {
  const [localDone, setLocalDone] = useState(false);

  // Reset checkmark + shimmer whenever the file text changes
  useEffect(() => {
    setLocalDone(false);
  }, [text]);

  return (
    <div
      style={{
        background: "#F3F3F1",
        border: "1px solid #E5E5E0",
        borderRadius: 8,
        padding: "10px 14px",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Left-to-right shimmer while typing — skeleton-loading style, NOT a spinner */}
      {isWorking && !localDone && !reduced && (
        <motion.div
          aria-hidden
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            width: "45%",
            background:
              "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.65) 50%, transparent 100%)",
          }}
          animate={{ x: ["-100%", "320%"] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
      <div style={{ position: "relative", zIndex: 1 }}>
        <CharacterTyper
          key={text}
          text={text}
          reduced={reduced}
          onDone={() => setLocalDone(true)}
        />
      </div>
    </div>
  );
}

// ─── Done pill ────────────────────────────────────────────────────────────────

function DonePill({
  steps,
  onExpand,
}: {
  steps: number;
  onExpand: () => void;
}) {
  return (
    <motion.button
      initial={{ opacity: 0, scale: 0.92, y: 4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.92, y: 4 }}
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
      onClick={onExpand}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        background: "#F9FAFB",
        border: "1px solid #E5E5E0",
        borderRadius: 999,
        padding: "5px 14px",
        fontSize: 13,
        color: "#6B6B6B",
        cursor: "pointer",
        fontFamily: "inherit",
        lineHeight: 1.4,
      }}
    >
      <Check size={12} style={{ color: "#10B981" }} strokeWidth={2.5} />
      Done · {steps} step{steps !== 1 ? "s" : ""}
      <ChevronDown size={12} style={{ color: "#9B9BA5" }} />
    </motion.button>
  );
}

// ─── Expanded history view ────────────────────────────────────────────────────

function ExpandedHistory({
  files,
  planSentence,
  onCollapse,
}: {
  files: string[];
  planSentence?: string;
  onCollapse: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
      style={{ overflow: "hidden" }}
    >
      <div
        style={{
          background: "#F9FAFB",
          border: "1px solid #E5E5E0",
          borderRadius: 10,
          padding: "12px 14px",
        }}
      >
        {planSentence && (
          <p style={{ fontSize: 13, color: "#6B6B6B", marginBottom: 10, lineHeight: 1.5 }}>
            {planSentence}
          </p>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          {files.map((file, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                fontSize: 12,
                fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
                color: "#6B6B6B",
              }}
            >
              <Check size={11} style={{ color: "#10B981", flexShrink: 0 }} strokeWidth={2.5} />
              <span>{file}</span>
            </div>
          ))}
        </div>
        <button
          onClick={onCollapse}
          style={{
            marginTop: 10,
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            fontSize: 12,
            color: "#9B9BA5",
            background: "none",
            border: "none",
            cursor: "pointer",
            padding: 0,
            fontFamily: "inherit",
          }}
        >
          <ChevronUp size={11} />
          Collapse
        </button>
      </div>
    </motion.div>
  );
}

// ─── Main AgentStatus component ───────────────────────────────────────────────

export type AgentStatusPhase = "thinking" | "working" | "done";

export function AgentStatus({
  phase,
  planSentence,
  currentFile,
  totalFiles = 0,
  allFiles = [],
}: {
  phase: AgentStatusPhase;
  /** Real Gemini-generated plan sentence (from planBuild response) */
  planSentence?: string;
  /** Real current file path from plan.files[activeFile] */
  currentFile?: string;
  totalFiles?: number;
  allFiles?: string[];
}) {
  const reduced = usePrefersReducedMotion();

  // Whether the sentence has finished streaming (gates box appearance)
  const [sentenceDone, setSentenceDone] = useState(false);
  // Whether to show collapsed pill
  const [showPill, setShowPill] = useState(false);
  // Expanded history
  const [expanded, setExpanded] = useState(false);

  // Reset when a new generation starts (planSentence resets to empty first)
  useEffect(() => {
    if (!planSentence) {
      setSentenceDone(false);
      setShowPill(false);
      setExpanded(false);
    }
  }, [planSentence]);

  useEffect(() => {
    if (phase === "thinking") {
      setSentenceDone(false);
      setShowPill(false);
      setExpanded(false);
    }
  }, [phase]);

  // After "done" → wait 1.5 s → collapse to pill
  useEffect(() => {
    if (phase === "done" && !showPill) {
      const id = setTimeout(() => setShowPill(true), 1500);
      return () => clearTimeout(id);
    }
  }, [phase, showPill]);

  return (
    <div style={{ minHeight: 32 }}>
      <AnimatePresence mode="wait">
        {/* ── Phase 1: ONLY glow ── */}
        {phase === "thinking" && (
          <motion.div key="phase-thinking" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
            <BreathingGlow reduced={reduced} />
          </motion.div>
        )}

        {/* ── Phase 4: Done pill ── */}
        {phase === "done" && showPill && (
          <motion.div key="phase-pill">
            <AnimatePresence mode="wait">
              {expanded ? (
                <ExpandedHistory
                  key="expanded"
                  files={allFiles}
                  planSentence={planSentence}
                  onCollapse={() => setExpanded(false)}
                />
              ) : (
                <DonePill
                  key="pill"
                  steps={totalFiles}
                  onExpand={() => setExpanded(true)}
                />
              )}
            </AnimatePresence>
          </motion.div>
        )}

        {/* ── Phase 2 + 3: sentence → box ── */}
        {phase === "working" && !showPill && (
          <motion.div
            key="phase-working"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            {/* Phase 2 — plain sentence, NO BOX, streams word-by-word */}
            {planSentence && (
              <WordStream
                text={planSentence}
                reduced={reduced}
                onDone={() => setSentenceDone(true)}
              />
            )}

            {/* Phase 3 — box only after sentence finishes */}
            <AnimatePresence>
              {(sentenceDone || reduced) && currentFile && (
                <motion.div
                  key="status-box"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
                >
                  <StatusBox
                    text={`Writing file: ${currentFile}`}
                    isWorking={phase === "working"}
                    reduced={reduced}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── WorkingFiles (kept for any remaining import references) ─────────────────
// This is now superseded by AgentStatus. Exported as a no-op stub.

export function WorkingFiles(_props: { files: string[]; activeIndex: number }) {
  return null;
}
