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

/** Phase accents — monochrome. The run reads as ink on a gray surface, the
 *  way Base44's agent does; intensity carries the phase, not hue. */
export const PHASE_ACCENT: Record<AgentPhase, string> = {
  understand: "#52525B",
  plan: "#18181B",
  research: "#3F3F46",
  build: "#18181B",
  verify: "#27272A",
  debug: "#3F3F46",
  command: "#27272A",
  deploy: "#18181B",
};

export const PHASE_TEXT: Record<AgentPhase, string> = {
  understand: "text-zinc-600",
  plan: "text-zinc-900",
  research: "text-zinc-700",
  build: "text-zinc-900",
  verify: "text-zinc-800",
  debug: "text-zinc-700",
  command: "text-zinc-800",
  deploy: "text-zinc-900",
};

/** Chip backgrounds — neutral gray tints, one family. */
export const PHASE_TINT: Record<AgentPhase, string> = {
  understand: "bg-zinc-100 border-zinc-200",
  plan: "bg-zinc-100 border-zinc-300",
  research: "bg-zinc-100 border-zinc-200",
  build: "bg-zinc-100 border-zinc-300",
  verify: "bg-zinc-100 border-zinc-200",
  debug: "bg-zinc-100 border-zinc-200",
  command: "bg-zinc-100 border-zinc-300",
  deploy: "bg-zinc-100 border-zinc-300",
};

/** Verb badges for work rows, Base44 wording. */
export type VerbKind = "write" | "edit" | "read" | "search" | "command" | "check" | "research" | "think";

export const VERB: Record<VerbKind, { live: string; done: string; chip: string }> = {
  write: { live: "Writing", done: "Wrote", chip: "bg-zinc-900 text-zinc-50 border-zinc-900" },
  edit: { live: "Editing", done: "Edited", chip: "bg-zinc-100 text-zinc-700 border-zinc-300" },
  read: { live: "Reading", done: "Read", chip: "bg-zinc-100 text-zinc-600 border-zinc-200" },
  search: { live: "Searching", done: "Searched", chip: "bg-zinc-100 text-zinc-700 border-zinc-200" },
  command: { live: "Running", done: "Ran", chip: "bg-zinc-900 text-zinc-100 border-zinc-900" },
  check: { live: "Checking", done: "Checked", chip: "bg-zinc-100 text-zinc-700 border-zinc-200" },
  research: { live: "Opening", done: "Opened", chip: "bg-zinc-100 text-zinc-700 border-zinc-200" },
  think: { live: "Thinking", done: "Thought", chip: "bg-zinc-100 text-zinc-700 border-zinc-300" },
};

/** Card surface used by every run surface. */
export const CARD = "rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]";

/** Terminal surface — the one deliberate dark island, like Base44 code blocks. */
export const TERMINAL = "rounded-lg border border-slate-800 bg-slate-950";
