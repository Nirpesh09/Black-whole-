// Mid-run fixes (2026-12-05): a Max run died at 5m 49s on an unclassifiable
// mid-run stream error, the footer counter stayed at "Thinking · 0 steps"
// while files were written, and the model invented a future verification
// date ("Prices verified as of 23 Dec 2026" on 5 Dec 2026).
//
// Fixes B (diag field on bgBodySchema) and C (regenerate() resume) are
// wiring in a server route and a React hook respectively and are verified
// by parse check + the live test, not here: the route module is not
// importable in this harness (TanStack route + Supabase import chain) and
// the hook needs a React render harness.
import { describe, expect, it } from "vitest";
import { shouldRetryStreamFailure } from "../run-health";
import { collectActivity, type AnyPart } from "../../components/agent/activity";
import {
  capabilityBlock,
  formatResearchForSystem,
  type ResearchFinding,
} from "../reasoning-effort";

describe("shouldRetryStreamFailure (Fix A)", () => {
  it("retries a transient failure whatever its kind", () => {
    expect(
      shouldRetryStreamFailure({
        transientFailure: true,
        lastFailureWasStreamError: true,
        lastFailKind: "capacity",
      }),
    ).toBe(true);
    expect(
      shouldRetryStreamFailure({
        transientFailure: true,
        lastFailureWasStreamError: true,
        lastFailKind: "auth",
      }),
    ).toBe(true);
  });

  it("retries an unclassifiable mid-run stream error (kind 'other')", () => {
    // The 5m 49s death: a stream error that matched no transient regex,
    // so isTransientAiFailure was false and the run settled failed with
    // the drain's retry budget unspent.
    expect(
      shouldRetryStreamFailure({
        transientFailure: false,
        lastFailureWasStreamError: true,
        lastFailKind: "other",
      }),
    ).toBe(true);
  });

  it("does NOT retry a prose-only answer (no stream error happened)", () => {
    // attemptNoToolCalls sets streamErrorMessage without any error ever
    // being caught; retrying that would loop forever on a model that
    // answers in prose.
    expect(
      shouldRetryStreamFailure({
        transientFailure: false,
        lastFailureWasStreamError: false,
        lastFailKind: "other",
      }),
    ).toBe(false);
  });

  it("does NOT retry request / dead / auth stream errors", () => {
    for (const kind of ["request", "dead", "auth"] as const) {
      expect(
        shouldRetryStreamFailure({
          transientFailure: false,
          lastFailureWasStreamError: true,
          lastFailKind: kind,
        }),
      ).toBe(false);
    }
  });

  it("does NOT retry a capacity failure that was not flagged transient", () => {
    // Capacity IS retryable, but only via the transient flag (the
    // attempt loop sets it when describeAiError says so). A bare
    // capacity kind without the flag means the round ended another way.
    expect(
      shouldRetryStreamFailure({
        transientFailure: false,
        lastFailureWasStreamError: true,
        lastFailKind: "capacity",
      }),
    ).toBe(false);
  });
});

describe("collectActivity timeline entries (Fix D)", () => {
  it("counts data-timeline lines when there are no tool steps", () => {
    const activity = collectActivity(
      [
        { type: "reasoning", text: "Researching scooters" },
        {
          type: "data-timeline",
          entries: ["✓ Research complete", "→ Writing styles.css", "✓ styles.css written"],
        },
      ] as AnyPart[],
      true,
    );
    expect(activity.steps).toHaveLength(0);
    expect(activity.timelineEntries).toHaveLength(3);
    expect(activity.timelineEntries[0]).toContain("Research complete");
  });

  it("does not turn timeline lines into tool steps", () => {
    const activity = collectActivity(
      [{ type: "data-timeline", entries: ["✓ Done"] }] as AnyPart[],
      true,
    );
    expect(activity.steps).toHaveLength(0);
    expect(activity.timelineEntries).toHaveLength(1);
  });

  it("keeps real tool steps in steps and timeline lines separate", () => {
    const activity = collectActivity(
      [
        { type: "tool-write_file", toolCallId: "w1", state: "output-available", input: { path: "index.html" }, output: { path: "index.html" } },
        { type: "data-timeline", entries: ["✓ index.html written"] },
      ] as AnyPart[],
      true,
    );
    expect(activity.steps.length).toBeGreaterThan(0);
    expect(activity.timelineEntries).toHaveLength(1);
  });

  it("is empty for a message with neither steps nor timeline", () => {
    const activity = collectActivity([{ type: "text", text: "hello" }] as AnyPart[], false);
    expect(activity.steps).toHaveLength(0);
    expect(activity.timelineEntries).toHaveLength(0);
  });
});

describe("research date context (Fix E)", () => {
  const findings: ResearchFinding[] = [
    {
      query: "electric scooters India 2026 price",
      provider: "tavily",
      answer: null,
      results: [
        {
          title: "Ola S1 Pro price",
          url: "https://example.com/ola-s1-pro",
          snippet: "Rs 1.30 lakh ex-showroom",
        },
      ],
    },
  ];

  it("stamps the retrieval date on the research block", () => {
    const text = formatResearchForSystem(findings, new Date("2026-12-05T06:00:00Z"));
    expect(text).toContain("retrieved 2026-12-05");
    expect(text).toContain("https://example.com/ola-s1-pro");
  });

  it("defaults the retrieval date to today", () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(formatResearchForSystem(findings)).toContain(`retrieved ${today}`);
  });

  it("never invents a verification date when there are no sources", () => {
    const text = formatResearchForSystem([]);
    expect(text).not.toContain("verified as of");
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it("tells High/Max the current date and forbids invented dates", () => {
    const today = new Date().toISOString().slice(0, 10);
    // Reasoning levels: standard = Low, deep = Medium, expert = High, max = Max.
    for (const level of ["expert", "max"] as const) {
      const block = capabilityBlock(level);
      expect(block).toContain(`today is ${today}`);
      expect(block).toContain("write no date at all");
    }
  });

  it("leaves Low/Medium capability blocks empty as before", () => {
    expect(capabilityBlock("standard")).toBe("");
    expect(capabilityBlock("deep")).toBe("");
  });
});
