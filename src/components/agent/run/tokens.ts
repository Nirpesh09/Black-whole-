// ---------------------------------------------------------------------------
// Black Whole agent run — design tokens (light-workspace first).
//
// The workspace is a LIGHT surface. Everything here is tuned for contrast on
// near-white cards: solid ink text, dark terminal blocks, colored status
// chips, and glows that read as soft colored shadows — never glow-only text.
// -----------------------------------------------------------------------------

import type { AgentPhase } from "@/lib/agent-phase";

/** Solid ink scale. Never transparent, never glow-reliant. */
export const INK = {
  title: "text-slate-900",
  body: "text-slate-600",
  meta: "text-slate-500",
  faint: "text-slate-400",
} as const;

/** Phase accents that stay readable on white. */
export const PHASE_ACCENT: Record<AgentPhase, string> = {
  understand: "#0EA5E9",
  plan: "#7C3AED",
  research: "#0284C7",
  build: "#4F46E5",
  verify: "#059669",
  debug: "#D97706",
  command: "#0891B2",
  deploy: "#DC2626",
};

export const PHASE_TEXT: Record<AgentPhase, string> = {
  understand: "text-sky-700",
  plan: "text-violet-700",
  research: "text-sky-800",
  build: "text-indigo-700",
  verify: "text-emerald-700",
  debug: "text-amber-700",
  command: "text-cyan-800",
  deploy: "text-rose-700",
};

/** Chip backgrounds — 8–12% tint of the accent. */
export const PHASE_TINT: Record<AgentPhase, string> = {
  understand: "bg-sky-100/70 border-sky-200",
  plan: "bg-violet-100/70 border-violet-200",
  research: "bg-sky-50 border-sky-200",
  build: "bg-indigo-100/70 border-indigo-200",
  verify: "bg-emerald-100/70 border-emerald-200",
  debug: "bg-amber-100/70 border-amber-200",
  command: "bg-cyan-100/70 border-cyan-200",
  deploy: "bg-rose-100/70 border-rose-200",
};

/** Verb badges for work rows, Base44 wording. */
export type VerbKind = "write" | "edit" | "read" | "search" | "command" | "check" | "research" | "think";

export const VERB: Record<VerbKind, { live: string; done: string; chip: string }> = {
  write: { live: "Writing", done: "Wrote", chip: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  edit: { live: "Editing", done: "Edited", chip: "bg-amber-50 text-amber-700 border-amber-200" },
  read: { live: "Reading", done: "Read", chip: "bg-slate-100 text-slate-600 border-slate-200" },
  search: { live: "Searching", done: "Searched", chip: "bg-sky-50 text-sky-700 border-sky-200" },
  command: { live: "Running", done: "Ran", chip: "bg-slate-900 text-slate-100 border-slate-900" },
  check: { live: "Checking", done: "Checked", chip: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  research: { live: "Opening", done: "Opened", chip: "bg-cyan-50 text-cyan-800 border-cyan-200" },
  think: { live: "Thinking", done: "Thought", chip: "bg-violet-50 text-violet-700 border-violet-200" },
};

/** Card surface used by every run surface. */
export const CARD = "rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]";

/** Terminal surface — the one deliberate dark island, like Base44 code blocks. */
export const TERMINAL = "rounded-lg border border-slate-800 bg-slate-950";
