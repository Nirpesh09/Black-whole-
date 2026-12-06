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
    blurb: "Researches first, tests in a loop, strongest models — plans, checks and repairs more.",
  },
  max: {
    label: "Max",
    nativeEffort: "high",
    thinkingBudget: 16384,
    thinkingMaxTokens: 5000,
    blurb: "Nothing held back: full research, the deepest test loop, the best AI available.",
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

// ─── Capability levels ──────────────────────────────────────────────────────
// The effort level also raises what the agent can DO, not just how deep it
// thinks. Low and Medium are the normal agent: the thinking pass, one
// verification round, the healthiest provider. High and Max are a different
// class: real web research first, a test-and-repair loop until clean, and
// the strongest healthy provider available. The research calls, verify
// passes and repair passes are metered by usage-pricing.ts, so the charge
// reflects the real work — never a flat fee for research that did not happen.

export type CapabilityConfig = {
  /** Web-search queries the research pass runs before the build (0 = off). */
  researchQueries: number;
  /** Max results kept per research query. */
  researchMaxResults: number;
  /** Repair rounds the auto-check budget allows (was a flat 3 for all levels). */
  maxRepairRounds: number;
  /** Extra turns the drain allows before the run settles (was a flat 3). */
  maxContinuationRounds: number;
  /** Total nudges the drain allows before the run fails honestly (was 6). */
  maxTotalNudges: number;
  /** When true, provider selection prefers the strongest healthy model over the fastest one. */
  preferCapability: boolean;
};

export const CAPABILITY_LEVELS: Record<ReasoningLevel, CapabilityConfig> = {
  standard: {
    researchQueries: 0,
    researchMaxResults: 0,
    maxRepairRounds: 3,
    maxContinuationRounds: 3,
    maxTotalNudges: 6,
    preferCapability: false,
  },
  deep: {
    researchQueries: 0,
    researchMaxResults: 0,
    maxRepairRounds: 3,
    maxContinuationRounds: 3,
    maxTotalNudges: 6,
    preferCapability: false,
  },
  expert: {
    researchQueries: 3,
    researchMaxResults: 6,
    maxRepairRounds: 5,
    maxContinuationRounds: 5,
    maxTotalNudges: 8,
    preferCapability: true,
  },
  max: {
    researchQueries: 6,
    researchMaxResults: 8,
    maxRepairRounds: 8,
    maxContinuationRounds: 6,
    maxTotalNudges: 10,
    preferCapability: true,
  },
};

export function capabilityConfig(level: ReasoningLevel): CapabilityConfig {
  return CAPABILITY_LEVELS[level];
}

// ─── Research pass ────────────────────────────────────────────────────────
// High/Max research is real: the model itself writes the search queries, the
// searches run through the existing researchWeb (Google grounding, then
// Tavily), and the findings — with their real source URLs — go into the run.
// When no provider answers, the run gets an honest "no sources" note and
// builds from the request alone. Nothing is ever invented.

export type ResearchFinding = {
  query: string;
  provider: string;
  answer: string | null;
  results: { title: string; url: string; snippet: string }[];
};

/** Ask the model for the concrete web searches that would ground this build in real, current facts. Strict JSON array of strings — nothing else. */
export function buildResearchQueryPrompt(input: {
  prompt: string;
  thinking: string;
  maxQueries: number;
}): string {
  const { prompt, thinking, maxQueries } = input;
  return [
    `You are preparing web research for a website-building agent. The user asked for:`,
    (prompt ?? "").trim().slice(0, 2000) || "(no prompt text)",
    thinking ? `\nThe agent's thinking plan so far:\n${thinking.slice(0, 4000)}` : "",
    `\nList ${maxQueries} web-search queries that would ground this build in REAL, current facts — official docs, current best practices, real API or library versions, real data or prices where the request implies them. Each query must be specific enough to search (a topic + what to confirm). Skip anything the request already answers itself; skip generic queries.`,
    `Reply with a JSON array of strings ONLY, e.g. ["query one", "query two"]. No commentary, no markdown, no code fences.`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Parse the model's query list. Anything unparseable yields no queries — never a guessed query. */
export function parseResearchQueries(text: string, maxQueries: number): string[] {
  if (!text || maxQueries <= 0) return [];
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  try {
    const parsed: unknown = JSON.parse(text.slice(start, end + 1));
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item !== "string") continue;
      const q = item.trim().slice(0, 200);
      if (q.length < 3 || seen.has(q.toLowerCase())) continue;
      seen.add(q.toLowerCase());
      out.push(q);
      if (out.length >= maxQueries) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** Format live research findings for the run's system prompt. Sources are real or the section says plainly that none were found — never invented. The retrieval date rides along: without a "today" anywhere in the prompt the model invented one ("Prices verified as of 23 Dec 2026" on 5 Dec 2026) — a date claim with no source behind it. */
export function formatResearchForSystem(
  findings: ResearchFinding[],
  retrievedAt: Date = new Date(),
): string {
  const retrieved = retrievedAt.toISOString().slice(0, 10);
  if (findings.length === 0) {
    return `## Research — no live sources\nLive web research returned no usable sources for this request. Build from the request alone. Do NOT invent facts, versions, prices, documentation, or sources — if you do not know something, say so or leave it out.`;
  }
  const lines: string[] = [
    `## Research — live sources, retrieved ${retrieved} (use these facts; cite them with their URLs when you mention them)`,
  ];
  for (const f of findings) {
    lines.push(`\n### ${f.query} (via ${f.provider})`);
    if (f.answer) lines.push(`Summary: ${f.answer.slice(0, 800)}`);
    for (const r of f.results) {
      lines.push(
        `- ${r.title} — ${r.url}${r.snippet ? ` — ${r.snippet.slice(0, 300)}` : ""}`,
      );
    }
  }
  return lines.join("\n");
}

/** Token estimate for prompt text: chars/4, padded 8% — the same estimator
 *  build-chat's pre-flight uses. Real tokenizers came out ~8% denser than
 *  chars/4 on this prompt, so the pad is load-bearing, not cosmetic. */
export function estimateTextTokens(chars: number): number {
  return Math.ceil((Math.max(0, chars) / 4) * 1.08);
}

/** Conservative per-tool allowance (tokens) for the tool definitions the
 *  provider receives as JSON Schema. build-chat's pre-flight used to
 *  measure tools with JSON.stringify of the zod-backed tool objects —
 *  but zod v3 stores a schema's shape as a lazy function, which
 *  JSON.stringify drops, so the measured size is roughly half the JSON
 *  Schema the provider actually tokenizes (verified: a 3-field tool
 *  serializes to ~314 chars while its JSON Schema is ~600-900). A
 *  typical tool's schema is 400-2,500 chars (100-600 tokens); 300/tool
 *  keeps the estimate honest without starving the reply budget. */
export const TOOL_DEFINITION_TOKEN_ALLOWANCE = 300;

/**
 * Shrink research findings to fit a char budget, preserving citations
 * longest: drop snippets first (the bulky prose), then answers, then cap
 * results per query at 3, then drop whole findings from the end — keeping
 * at least one. Titles + URLs (the citable facts) are the last thing to
 * go. Pure: the caller formats the trimmed findings with
 * formatResearchForSystem. Already under budget returns the input
 * unchanged (same reference).
 *
 * (2026-12-05 Max live test: the full Max research section is ~20-28k
 * chars — ~5,000-6,900 tokens — and the pre-flight estimate never saw
 * it, so the first run died at 24,001/24,000 tokens. Trimming snippets
 * alone frees ~80% of the section while keeping every source citable.)
 */
export function trimResearchFindings(
  findings: ResearchFinding[],
  maxChars: number,
): ResearchFinding[] {
  const size = (fs: ResearchFinding[]) => formatResearchForSystem(fs).length;
  if (size(findings) <= maxChars) return findings;
  // 1. Drop snippets — the bulk of the section, and the least citable part.
  let trimmed: ResearchFinding[] = findings.map((f) => ({
    ...f,
    results: f.results.map((r) => ({ ...r, snippet: "" })),
  }));
  if (size(trimmed) <= maxChars) return trimmed;
  // 2. Drop answers.
  trimmed = trimmed.map((f) => ({ ...f, answer: null }));
  if (size(trimmed) <= maxChars) return trimmed;
  // 3. Cap results per query at 3.
  trimmed = trimmed.map((f) => ({ ...f, results: f.results.slice(0, 3) }));
  if (size(trimmed) <= maxChars) return trimmed;
  // 4. Drop whole findings from the end, keeping at least one.
  while (trimmed.length > 1 && size(trimmed) > maxChars) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed;
}

// ─── Mode statement ───────────────────────────────────────────────────────
// The effort level is applied server-side (budgets, research pass, repair
// rounds, provider preference) but the model itself was never TOLD which
// mode it is on — on Low/Medium the capability block is empty, so the
// system prompt carries no level at all, and on High/Max only the
// capability mandate hints at it. A user on Plan mode with nothing chosen
// (the default) runs on Low and the agent has no way to know it, so it
// cannot work "according to the mode". This line goes into the system
// prompt on EVERY level and every run (build and plan alike): the mode
// identity plus how that mode works. Unset/normalised-away levels are
// Low by construction (normalizeReasoningLevel defaults to "standard").
// Credit caps and level definitions are unchanged — only visibility.
export function modeStatement(level: ReasoningLevel): string {
  const per: Record<ReasoningLevel, string> = {
    standard: `Work fast and light: think briefly (2-4 bullets), make the change, verify once with the healthiest provider. Do NOT do deep web research, multi-round repair loops, or strongest-model routing — that is not what this level is for. If the user wants more depth they will pick a higher level.`,
    deep: `Think before you write — the right choice for most builds. Plan the pieces, build them, verify once and fix what fails. No forced web research and no extended repair loop: keep it to the work in front of you.`,
    expert: `Research first, then build, then test in a loop. Use web_search for the facts this build depends on, verify with run_checks / verify_preview, and repair until clean or the repair budget is spent.`,
    max: `Nothing held back: the deepest research and the fullest test loop, the best healthy AI available. Research everything relevant, test everything in a loop until clean, leave no claim ungrounded.`,
  };
  const lead =
    level === "standard"
      ? `You are running on LOW mode — the default when the user picks no level.`
      : `You are running on ${REASONING_LEVELS[level].label.toUpperCase()} mode.`;
  return `## Mode — ${REASONING_LEVELS[level].label}\n${lead} ${per[level]}`;
}

/** The capability block appended to the run's system prompt on High/Max. Empty on Low/Medium — normal behaviour there. */
export function capabilityBlock(level: ReasoningLevel): string {
  if (level !== "expert" && level !== "max") return "";
  const depth =
    level === "max"
      ? `You are running at MAX: the deepest research and the fullest test loop. Research EVERYTHING relevant with web_search before and during the build — docs, current best practices, real versions, real data. Leave no claim ungrounded. The forced research pass already ran once for this run — do NOT re-research what it covered. Use web_search only for a specific fact that is still missing, a few calls at most. If two web searches in a row return no usable sources, STOP searching and build from the request alone — searching again will not help. Once the build is written AND verified (run_checks or verify_preview passed), STOP researching — do not call web_search or read_file again; reflect once and finish.`
      : `You are running at HIGH: research first, then build, then test in a loop. Use web_search for the facts this build depends on — docs, current best practices, real versions — before you write the code. The forced research pass already ran once for this run — do NOT re-research what it covered. Use web_search only for a specific fact that is still missing, a few calls at most. If two web searches in a row return no usable sources, STOP searching and build from the request alone.`;
  return [
    `## Capability — ${level === "max" ? "MAX" : "HIGH"} mode`,
    depth,
    `NOTHING GUESSED: every fact, version, price, or claim in the build must come from live research results in this run (see the Research section) or from the files you actually read. If research returned nothing useful for a point, say so in one line and build from the request alone — never invent a source, a version number, or a fact. A cited source with a real URL beats a confident guess, every time.`,
    `DATES: today is ${new Date().toISOString().slice(0, 10)}. Never write a "verified as of", "updated", or publication date unless it comes from a research source — if no source gives a date, write no date at all. An invented date is a guessed fact.`,
    `TEST EVERYTHING IN A LOOP: after writing, run the checks (run_checks, verify_preview, run_tests where a suite exists, run_dev_server to prove it serves). If anything fails, read the REAL error, fix the cause, and re-verify — repeat until clean or the repair budget is spent. Only report "done" when the latest checks actually passed. Never report a fix you did not re-run the failing check for.`,
  ].join("\n");
}

// ─── Resume detection ─────────────────────────────────────────────────────
// The drain resumes a run in three ways, and all prepend an instruction
// instead of a user message: the continuation nudge ("Continue the task
// you were given..."), the guardian resume ("[Continuing an interrupted
// run..."), and the follow-up chip the workspace offers after a failed run
// ("Continue from where it stopped"). A round whose last user text is one
// of those is a RESUME round, not a fresh turn: the thinking plan and the
// research findings from the first round are already in the conversation
// history, so re-running the thinking + research pre-pass would only burn
// minutes of the round's stream budget and re-stream the same blocks. And
// such an instruction must never be persisted as a user chat message.
// The chip text was missing here (2026-12-05 Max live test): the retried
// run re-ran the thinking + research pre-pass on the content-free chip
// text, so the thinking model concluded it had "no prior context" and the
// query-gen model invented off-topic queries ("React Code Splitting and
// Lazy Loading Best Practices (2026)") for a scooter landing page.
export const RESUME_MARKERS = [
  "Continue the task you were given",
  "[Continuing an interrupted run",
  "Continue from where it stopped",
] as const;

export function isResumeInstruction(text: string): boolean {
  const t = (text ?? "").trim();
  if (!t) return false;
  return RESUME_MARKERS.some((m) => t.startsWith(m));
}

// ─── Research data part ───────────────────────────────────────────────────
// The forced research pass used to stream only as reasoning deltas, which
// the client merges into the single "Thought process" block with the
// thinking text — so the research was never visible as its own block, and
// when no provider answered there was nothing to see at all. It now also
// streams as a structured data-research part the client renders as a
// second, dedicated Research block (real source URLs when search worked,
// an explicit no-sources note when it did not — never invented URLs).
export type ResearchData = {
  queries: string[];
  sourcesFound: boolean;
  /** Present only when no usable sources were found. */
  note: string | null;
  findings: Array<{
    query: string;
    provider: string;
    answer: string | null;
    results: Array<{ title: string; url: string; snippet: string }>;
  }>;
};

export const NO_RESEARCH_SOURCES_NOTE =
  "Live web research returned no usable sources for this request — building from the request alone, no invented sources.";

export function buildResearchData(
  findings: ResearchFinding[],
  queries: string[],
): ResearchData {
  if (findings.length === 0) {
    return { queries, sourcesFound: false, note: NO_RESEARCH_SOURCES_NOTE, findings: [] };
  }
  return {
    queries,
    sourcesFound: true,
    note: null,
    findings: findings.map((f) => ({
      query: f.query,
      provider: f.provider,
      answer: f.answer,
      results: f.results.map((r) => ({ title: r.title, url: r.url, snippet: r.snippet })),
    })),
  };
}

/**
 * Live research already in this conversation's history, for the CURRENT
 * request — or null when there is none to reuse.
 *
 * A retry (regenerate) re-runs the forced research pre-pass with the
 * ORIGINAL prompt, which is not a resume instruction — but the first run
 * already produced 30 real sources, persisted as a data-research part on
 * its error message. Re-running query-gen + searches burns minutes and
 * can return different (or zero) sources for the same request; reuse the
 * history's sources instead (2026-12-05 Max live test: the retry
 * re-researched and got a wrong-topic block).
 *
 * Only research produced FOR the current request counts: the findings
 * must sit in an assistant message AFTER the last user message carrying
 * a real prompt (not a resume/continue instruction). Research from an
 * earlier, different request in the same project — before the latest
 * prompt — is never reused. Findings are validated field by field;
 * malformed findings/results are dropped, never repaired, and at least
 * one finding with at least one real result (title + URL) is required.
 */
export function existingResearchFromMessages(messages: unknown[]): {
  findings: ResearchFinding[];
  queries: string[];
} | null {
  const list = Array.isArray(messages) ? messages : [];
  const userText = (m: unknown): string => {
    if (!m || typeof m !== "object") return "";
    const msg = m as { role?: unknown; content?: unknown; parts?: unknown };
    if (msg.role !== "user") return "";
    if (typeof msg.content === "string") return msg.content;
    if (Array.isArray(msg.parts)) {
      return msg.parts
        .filter(
          (p): p is { type?: unknown; text?: unknown } =>
            !!p && typeof p === "object" && (p as { type?: unknown }).type === "text",
        )
        .map((p) => (typeof p.text === "string" ? p.text : ""))
        .join(" ");
    }
    return "";
  };
  // Index of the last user message carrying a real prompt.
  let lastPromptIdx = -1;
  for (let i = list.length - 1; i >= 0; i--) {
    const text = userText(list[i]);
    if (text.trim() && !isResumeInstruction(text)) {
      lastPromptIdx = i;
      break;
    }
  }
  if (lastPromptIdx < 0) return null;
  const cleanResult = (r: unknown): ResearchFinding["results"][number] | null => {
    if (!r || typeof r !== "object") return null;
    const rec = r as { title?: unknown; url?: unknown; snippet?: unknown };
    if (typeof rec.title !== "string" || typeof rec.url !== "string") return null;
    if (!rec.title.trim() || !rec.url.trim()) return null;
    return {
      title: rec.title,
      url: rec.url,
      snippet: typeof rec.snippet === "string" ? rec.snippet : "",
    };
  };
  // Latest data-research part after the current prompt, newest first.
  for (let i = list.length - 1; i > lastPromptIdx; i--) {
    const m = list[i] as { role?: unknown; parts?: unknown } | null;
    if (!m || typeof m !== "object" || m.role !== "assistant") continue;
    if (!Array.isArray(m.parts)) continue;
    for (let j = m.parts.length - 1; j >= 0; j--) {
      const p = m.parts[j] as { type?: unknown; data?: unknown } | null;
      if (!p || typeof p !== "object" || p.type !== "data-research") continue;
      const data = p.data as {
        sourcesFound?: unknown;
        queries?: unknown;
        findings?: unknown;
      } | null;
      if (!data || typeof data !== "object" || data.sourcesFound !== true) continue;
      if (!Array.isArray(data.findings)) continue;
      const findings: ResearchFinding[] = [];
      for (const f of data.findings) {
        if (!f || typeof f !== "object") continue;
        const rec = f as { query?: unknown; provider?: unknown; answer?: unknown; results?: unknown };
        if (typeof rec.query !== "string" || !rec.query.trim()) continue;
        if (!Array.isArray(rec.results)) continue;
        const results = rec.results
          .map(cleanResult)
          .filter((r): r is ResearchFinding["results"][number] => r !== null);
        if (results.length === 0) continue;
        findings.push({
          query: rec.query,
          provider: typeof rec.provider === "string" ? rec.provider : "unknown",
          answer: typeof rec.answer === "string" ? rec.answer : null,
          results,
        });
      }
      if (findings.length === 0) continue;
      const queries = (Array.isArray(data.queries) ? data.queries : [])
        .filter((q): q is string => typeof q === "string" && q.trim().length > 0)
        .slice(0, 10);
      return { findings, queries };
    }
  }
  return null;
}

/**
 * The system-prompt research section for a RESUME round, built from the
 * first round's streamed sources — no query-gen, no new searches, no
 * re-streamed data-research block, no metering. Returns "" when there is
 * nothing to reuse.
 *
 * Why this exists: on a resume round the forced research pre-pass is
 * skipped, so the system prompt carries NO research section — and the
 * first run's sources exist ONLY as a data-research UI part in history,
 * which never reaches the model (convertToModelMessages drops data-*
 * parts; the repo carries research to the model via the system prompt).
 * The model therefore has zero sources in context while the capability
 * block simultaneously says "do NOT re-research" AND "every fact must
 * come from live research results in this run (see the Research
 * section)" — a Research section that does not exist in its context.
 * Re-searching is the rational resolution: the 2026-12-06 Max live test
 * showed the drain's continuation re-running 4 web searches instead of
 * reusing the first run's 30 sources. The 52e41c1f reuse (this helper's
 * source) only ran INSIDE the pre-pass, which is skipped on resume
 * rounds, so it could never help a drain continuation.
 */
export function resumeResearchSection(
  messages: unknown[],
  maxChars: number,
): { section: string; findings: ResearchFinding[]; trimmed: boolean } {
  const reused = existingResearchFromMessages(messages);
  if (!reused) return { section: "", findings: [], trimmed: false };
  const findings = trimResearchFindings(reused.findings, maxChars);
  // trimResearchFindings returns the same reference when nothing was
  // cut, so a new array means the section was trimmed to fit.
  return { section: formatResearchForSystem(findings), findings, trimmed: findings !== reused.findings };
}

// ─── User-message persistence ─────────────────────────────────────────────
// build-chat's onFinish used to insert the last user message into history
// on EVERY stream finish — so a continuation round persisted the drain's
// "Continue the task..." instruction as a user message, and a retry/resume
// persisted the already-saved prompt a second (and third) time. The rule:
// never persist a resume instruction, and never persist a user message the
// database already holds from this turn.
export function shouldPersistUserMessage(input: {
  /** The message id the client sent (fresh sends carry a `user-` id). */
  id?: string | null;
  text: string;
  /** An identical user message already saved for this project recently. */
  hasRecentIdentical: boolean;
}): boolean {
  if (isResumeInstruction(input.text)) return false;
  if (!input.hasRecentIdentical) return true;
  // A fresh client send (optimistic `user-<timestamp>` id) is a genuinely
  // new turn even when the text matches an earlier one — persist it. A
  // history id (or no id) with a recent identical row is a resume or a
  // re-entry of the same turn — the row already exists, skip it.
  return typeof input.id === "string" && input.id.startsWith("user-");
}
