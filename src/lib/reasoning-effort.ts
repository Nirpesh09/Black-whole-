// Reasoning effort — pure, dependency-free.
//
// One source of truth for the Low / Medium / High / Max levels the user
// picks in the workspace composer. It owns three things, so the UI, the
// thinking pass and the credit meter can never disagree:
//
// 1. How deep the agent really thinks (explicit thinking pass budget +
//    native reasoning effort where the provider supports it).
// 2. What the thinking call is asked to do (the prompt builder below —
//    the model genuinely analyses the request; nothing here is canned
//    text, the prompt only frames the analysis).
// 3. What a prompt may cost at most (the credit cap ladder). The charge
//    itself is usage-based and lives in usage-pricing.ts; these caps are
//    the per-prompt ceilings the user set: a one-line prompt on Max costs
//    UP TO 15 credits, a big task on Max UP TO 115. Small = micro /
//    standard prompt tiers, big = heavy / deep prompt tiers.
export type ReasoningLevel = "standard" | "deep" | "expert" | "max";

export const REASONING_LEVEL_IDS = ["standard", "deep", "expert", "max"] as const;

export function normalizeReasoningLevel(value: unknown): ReasoningLevel {
  return value === "deep" || value === "expert" || value === "max" ? value : "standard";
}

export type ReasoningLevelConfig = {
  /** UI label. */
  label: string;
  /** Native reasoning effort sent where the provider supports it. */
  nativeEffort: "low" | "medium" | "high";
  /** Native thinking-token budget (Gemini thinking_config / OpenAI effort). */
  thinkingBudget: number;
  /** Output-token cap for the explicit thinking pass. */
  thinkingMaxTokens: number;
  /** Plain-language description of what the level does. */
  blurb: string;
};

export const REASONING_LEVELS: Record<ReasoningLevel, ReasoningLevelConfig> = {
  standard: {
    label: "Low",
    nativeEffort: "low",
    thinkingBudget: 1024,
    thinkingMaxTokens: 400,
    blurb: "Fastest answers. Good for small edits and quick questions.",
  },
  deep: {
    label: "Medium",
    nativeEffort: "medium",
    thinkingBudget: 4096,
    thinkingMaxTokens: 1200,
    blurb: "Thinks before it writes. The right choice for most builds.",
  },
  expert: {
    label: "High",
    nativeEffort: "high",
    thinkingBudget: 8192,
    thinkingMaxTokens: 2500,
    blurb: "Runs our strongest models at full effort — plans, checks and repairs more.",
  },
  max: {
    label: "Max",
    nativeEffort: "high",
    thinkingBudget: 16384,
    thinkingMaxTokens: 5000,
    blurb: "Nothing held back: the deepest loop, every check, repairs until it is clean.",
  },
};

/** Hard cap on the thinking text kept for the run (chars). The drain caps
 *  accumulated reasoning at 24k; the thinking pass stays well inside it. */
export const MAX_THINKING_CHARS = 12_000;

/** Depth instructions for the thinking call, per level. Low thinks briefly;
 *  Max analyses from several angles before it writes anything. */
const THINKING_DEPTH: Record<ReasoningLevel, string> = {
  standard: `Keep it brief: 2-4 short bullets — what the user wants, the one or
two files or changes that will do it, and the first step. Do not over-analyse
a small request.`,
  deep: `Think it through before planning: restate the goal in your own words,
list the pieces the build needs (pages, components, data, styling), sketch
the file plan, and note anything ambiguous you will decide yourself rather
than asking. End with the ordered steps you will take.`,
  expert: `Think thoroughly: restate the goal, break the work into its parts
(pages, components, data, styling, auth or state where relevant), weigh the
main approach against the obvious alternative and say why you picked one,
list the edge cases and risks (responsive, accessibility, broken states),
and lay out the ordered file plan plus how you will verify the result
(checks to run, what to look at in the preview).`,
  max: `Think deeply, from several angles, before you write anything:
1. Restate the user's real goal — what success looks like when they open it.
2. Analyse the request: every feature, page and behaviour it implies, and
   anything it leaves unsaid that you must decide yourself.
3. Consider the alternatives: the main approach, the obvious alternative,
   and why you are picking one over the other.
4. Plan the build file by file, in order, naming what each file does.
5. List the edge cases and risks (responsive, accessibility, empty and
   error states, auth, data) and how each will be handled.
6. Say how you will verify the result: which checks to run and what to
   confirm in the preview before calling it done.
Be concrete and specific to THIS request — never generic advice.`,
};

export function buildThinkingSystem(level: ReasoningLevel): string {
  return `You are the thinking step of a website-building agent. Analyse the
user's request and plan the build. Your output is the agent's private
thinking: it is shown to the user as the thought process, and the build
itself follows the plan you lay out here, so make it accurate and specific.
Write in plain text, no code blocks, no file contents — analysis and plan
only, never the code itself. ${THINKING_DEPTH[level]}`;
}

export function buildThinkingPrompt(input: {
  level: ReasoningLevel;
  prompt: string;
  intent?: string;
  mode?: string;
  isResume?: boolean;
}): string {
  const { level, prompt, intent, mode, isResume } = input;
  const trimmed = (prompt ?? "").trim().slice(0, 4000);
  const context = [
    intent && intent !== "conversation" ? `Run type: ${intent}.` : null,
    mode === "plan" ? "This run produces a plan only — no files are written yet." : null,
    isResume
      ? "This is a continuation: the build already started, some work is done. Focus your analysis on what is still missing and what could still go wrong."
      : null,
  ]
    .filter(Boolean)
    .join(" ");
  return [
    context ? `${context}\n` : "",
    `User request (${REASONING_LEVELS[level].label} thinking):\n${trimmed || "(no prompt text)"}`,
  ]
    .filter(Boolean)
    .join("\n");
}

// ─── Credit caps ────────────────────────────────────────────────────────────
// TOTAL charge per prompt, reserve included. The meter charges for the work
// actually done (tokens, thinking, tool calls, files) and clamps it to the
// cap below; the actual charge is whatever the work used, up to that cap.

export type TaskSize = "small" | "big";

/** Per-level cap ladder: { small prompt, big task }. */
export const REASONING_CREDIT_CAPS: Record<ReasoningLevel, { small: number; big: number }> = {
  standard: { small: 2, big: 10 },
  deep: { small: 5, big: 30 },
  expert: { small: 10, big: 65 },
  max: { small: 15, big: 115 },
};

/** Prompt tier (usage-pricing.ts) -> task size. micro/standard prompts are
 *  small; heavy/deep prompts are big tasks. */
export function taskSizeForTier(tier: string): TaskSize {
  return tier === "heavy" || tier === "deep" ? "big" : "small";
}

/** The most a prompt at this level and tier may cost, in credits. */
export function reasoningCreditCap(level: ReasoningLevel, tier: string): number {
  const size = taskSizeForTier(tier);
  return REASONING_CREDIT_CAPS[level][size];
}
