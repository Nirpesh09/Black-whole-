import { describe, expect, it } from "vitest";
import {
  describeAiError,
  isContextLengthError,
  toFailKind,
} from "../ai-errors";
import {
  TOOL_DEFINITION_TOKEN_ALLOWANCE,
  estimateTextTokens,
  formatResearchForSystem,
  trimResearchFindings,
  type ResearchFinding,
} from "../reasoning-effort";
import {
  isCompleteBuildRun,
  isEvidenceCompleteRun,
} from "../agent-build-completion";

// ─── Block 1: the 24k context overflow ────────────────────────────────────
// 2026-12-05 Max live test (diag on): the first run died ~90s after
// research with "maximum context length is 24000 tokens... prompt
// contains at least 24001 input tokens" — one token over — and the old
// "too big" relief burned both attempts on an output-cap shrink that
// cannot fix an input overflow.

function makeFindings(
  queries = 6,
  resultsPerQuery = 8,
): ResearchFinding[] {
  return Array.from({ length: queries }, (_, qi) => ({
    query: `top electric scooters India 2026 prices range top speed ${qi}`,
    provider: "tavily",
    answer: "A".repeat(800),
    results: Array.from({ length: resultsPerQuery }, (_, ri) => ({
      title: `Scooter source ${qi}-${ri} `.padEnd(60, "T"),
      url: `https://www.example.com/scooters/${qi}/${ri}/` + "u".repeat(50),
      snippet: "S".repeat(300),
    })),
  }));
}

describe("isContextLengthError — input-side overflow detection", () => {
  it("parses the live nested raw shape (AiError inside errors[] inside JSON)", () => {
    const raw =
      `{"errors":[{"message":"AiError: AiError: {"error":{"message":"This model's maximum context length is 24000 tokens. However, your prompt contains at least 24001 input tokens, which exceeds this li`;
    expect(isContextLengthError(raw)).toEqual({ window: 24000, promptTokens: 24001 });
  });

  it("parses a plain context-length message", () => {
    expect(
      isContextLengthError(
        "This model's maximum context length is 32000 tokens. However, your prompt contains at least 33000 input tokens.",
      ),
    ).toEqual({ window: 32000, promptTokens: 33000 });
  });

  it("parses max_model_len when no input-token count is given", () => {
    const parsed = isContextLengthError("context length exceeded max_model_len=24000");
    expect(parsed?.window).toBe(24000);
    expect(parsed?.promptTokens).toBeNull();
  });

  it("matches a loose context-overflow phrasing with an unknown window", () => {
    const parsed = isContextLengthError("Error: context length exceeded");
    expect(parsed).toEqual({ window: null, promptTokens: null });
  });

  it("returns null for a tools error and for unrelated text", () => {
    expect(
      isContextLengthError("This model does not support tools with this request"),
    ).toBeNull();
    expect(isContextLengthError("Agent chat failed, try again later.")).toBeNull();
    expect(isContextLengthError("")).toBeNull();
  });
});

describe("estimateTextTokens — the pre-flight estimator", () => {
  it("is chars/4 padded 8%, matching build-chat's pre-flight", () => {
    expect(estimateTextTokens(400)).toBe(108);
    expect(estimateTextTokens(0)).toBe(0);
    expect(estimateTextTokens(12000)).toBe(3240);
  });
});

describe("trimResearchFindings — shrink research to fit, citations last", () => {
  it("returns the input unchanged when already under budget", () => {
    const findings = makeFindings(2, 2);
    expect(trimResearchFindings(findings, 100_000)).toBe(findings);
  });

  it("trims a full Max payload to budget, dropping snippets first", () => {
    const findings = makeFindings();
    const full = formatResearchForSystem(findings);
    expect(full.length).toBeGreaterThan(20_000);
    // Budget that fits titles+URLs+answers but not 300-char snippets:
    // dropping snippets frees ~14.5k chars (27,691 -> ~13,147).
    const trimmed = trimResearchFindings(findings, 14_000);
    const section = formatResearchForSystem(trimmed);
    expect(section.length).toBeLessThanOrEqual(14_000);
    expect(section.length).toBeLessThan(full.length);
    // Snippets gone, answers and all six queries kept, URLs kept.
    expect(trimmed).toHaveLength(6);
    expect(trimmed.every((f) => f.results.every((r) => r.snippet === ""))).toBe(true);
    expect(trimmed.every((f) => f.answer !== null)).toBe(true);
    expect(section).toContain("https://www.example.com/scooters/0/0/");
    expect(section).toContain("https://www.example.com/scooters/5/7/");
  });

  it("drops answers, then caps results, then drops whole findings as the budget shrinks", () => {
    const findings = makeFindings();
    const tight = trimResearchFindings(findings, 3_000);
    const section = formatResearchForSystem(tight);
    expect(section.length).toBeLessThanOrEqual(3_000);
    expect(tight.every((f) => f.answer === null)).toBe(true);
    // Titles + URLs survive for every finding that remains.
    expect(section).toContain("https://www.example.com/");
    const tiny = trimResearchFindings(findings, 500);
    expect(tiny).toHaveLength(1);
    expect(formatResearchForSystem(tiny)).toContain("https://www.example.com/");
  });

  it("empty findings stay empty", () => {
    expect(trimResearchFindings([], 100)).toEqual([]);
  });

  it("the tool-definition allowance is a documented constant", () => {
    expect(TOOL_DEFINITION_TOKEN_ALLOWANCE).toBe(300);
  });
});

// ─── Block 2: tasks never advance, so the finish rule never fires ────────
// 2026-12-05 Max live test: tasks 0/5 from start to end (the model built
// everything in one build_website call and posted "Done" prose without
// ever calling update_tasks again), checks passed, 4 files on disk — yet
// the run looped into round 2 and died on "no healthy provider".

const EVIDENCE = {
  checksOk: true,
  projectFiles: [
    { path: "index.html" },
    { path: "styles.css" },
    { path: "script.js" },
    { path: "og-card.svg" },
  ],
  filesChanged: [{ path: "index.html" }, { path: "styles.css" }],
};

describe("isEvidenceCompleteRun — finish from server evidence, not tasks", () => {
  it("finishes the live case: 5 pending tasks, checks passed, files on disk", () => {
    expect(
      isEvidenceCompleteRun({
        ...EVIDENCE,
        tasks: Array.from({ length: 5 }, (_, i) => ({
          title: `task ${i}`,
          status: "pending",
        })),
      }),
    ).toBe(true);
  });

  it("finishes with no task list at all — the model may never create a plan", () => {
    expect(isEvidenceCompleteRun({ ...EVIDENCE, tasks: [] })).toBe(true);
    expect(isEvidenceCompleteRun(EVIDENCE)).toBe(true);
  });

  it("does NOT finish without a real passing check", () => {
    expect(isEvidenceCompleteRun({ ...EVIDENCE, checksOk: null })).toBe(false);
    expect(isEvidenceCompleteRun({ ...EVIDENCE, checksOk: false })).toBe(false);
  });

  it("does NOT finish with no files or no files changed (Spider-Verse protection)", () => {
    expect(isEvidenceCompleteRun({ ...EVIDENCE, projectFiles: [] })).toBe(false);
    expect(isEvidenceCompleteRun({ ...EVIDENCE, filesChanged: [] })).toBe(false);
  });

  it("does NOT finish over a failed task", () => {
    expect(
      isEvidenceCompleteRun({
        ...EVIDENCE,
        tasks: [
          { title: "build", status: "done" },
          { title: "deploy", status: "failed" },
        ],
      }),
    ).toBe(false);
  });

  it("isCompleteBuildRun still requires model-closed tasks (regression guard)", () => {
    expect(
      isCompleteBuildRun({
        tasks: Array.from({ length: 5 }, () => ({ status: "pending" })),
        checksOk: true,
        projectFiles: EVIDENCE.projectFiles,
      }),
    ).toBe(false);
    expect(
      isCompleteBuildRun({
        tasks: [{ status: "done" }, { status: "skipped" }],
        checksOk: true,
        projectFiles: EVIDENCE.projectFiles,
      }),
    ).toBe(true);
  });
});

// ─── Block 2c: TeraCompute permission-denied classification ───────────────
// 2026-12-05 Max live test, final failure: {"error":{"message":
// "TeraCompute access denied","type":"permission_error","code":
// "provider_permission_denied"}}. A permission-denied provider will never
// serve this key/model by waiting, so it gets the auth 24h exclusion.

describe("describeAiError — permission-denied is auth, not unknown", () => {
  it("classifies the exact live TeraCompute raw as auth with a 24h exclusion", () => {
    const raw =
      '{"error":{"message":"TeraCompute access denied","type":"permission_error","code":"provider_permission_denied"}}';
    const f = describeAiError(new Error(raw));
    expect(f.kind).toBe("auth");
    expect(toFailKind(f.kind, new Error(raw))).toBe("auth");
  });

  it("classifies bare access-denied / forbidden text as auth even with no status", () => {
    expect(describeAiError(new Error("access denied")).kind).toBe("auth");
    expect(describeAiError(new Error("403 Forbidden")).kind).toBe("auth");
    expect(describeAiError(new Error("permission_denied for this model")).kind).toBe("auth");
  });

  it("does not reclassify other failures (regression guard)", () => {
    expect(describeAiError(new Error("This model does not support tools")).kind).toBe(
      "model",
    );
    expect(describeAiError(new Error("unauthorized")).kind).toBe("auth");
    expect(describeAiError({ statusCode: 429, message: "rate limited" }).kind).toBe(
      "rate_limit",
    );
  });
});
