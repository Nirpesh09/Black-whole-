import { describe, expect, it } from "vitest";
import {
  describeAiError,
  isDisabledModelFailure,
  toFailKind,
} from "@/lib/ai-errors";
import { mergeSummaryChecksOk } from "@/lib/agent-build-completion";
import { resumeResearchSection } from "@/lib/reasoning-effort";
import { collectActivity, type AnyPart } from "@/components/agent/activity";
import { rowsFromParts } from "@/components/workspace/NormalRunTimeline";

// 2026-12-06 Max live test: the run still would not finish cleanly.
// Four proven causes, four fixes — see the file headers for the evidence.

// ─── Q4: Scaleway 423 "model has been disabled" ────────────────────────────

describe("finish-still-broken Q4: disabled-model (423) classification", () => {
  const scaleway423 = {
    statusCode: 423,
    error: {
      code: 423,
      message:
        "This model has been disabled from quotas or consumption limits. More information: https://www.scaleway.com/en/docs/generative-ai/",
    },
  };
  // How the failure actually arrives: the SDK wraps the provider error
  // in a retry wrapper whose message hides the cause.
  const scaleway423Nested = {
    message: "Failed after 3 attempts. Last error: This model has been disabled from quotas or consumption limits.",
    cause: scaleway423,
  };

  it("classifies the Scaleway 423 as kind model, not unknown", () => {
    expect(describeAiError(scaleway423).kind).toBe("model");
    expect(describeAiError(scaleway423Nested).kind).toBe("model");
  });

  it("maps a disabled model to failKind dead (24h exclusion, hard rejection)", () => {
    expect(toFailKind(describeAiError(scaleway423).kind, scaleway423)).toBe("dead");
    expect(toFailKind("model", scaleway423Nested)).toBe("dead");
  });

  it("detects disabled-model failures by status and by text", () => {
    expect(isDisabledModelFailure(scaleway423)).toBe(true);
    expect(isDisabledModelFailure(scaleway423Nested)).toBe(true);
    expect(isDisabledModelFailure({ message: "This model has been disabled from quotas" })).toBe(true);
    expect(isDisabledModelFailure({ message: "Model is turned off on the provider right now" })).toBe(true);
    expect(isDisabledModelFailure({ statusCode: 423, message: "Locked" })).toBe(true);
    expect(isDisabledModelFailure({ statusCode: 400, message: "Model does not support tools" })).toBe(false);
    expect(isDisabledModelFailure({ statusCode: 500, message: "Internal server error" })).toBe(false);
  });

  it("keeps the previous mappings for everything else", () => {
    // A request-shape model error stays "request" (10-min staleness).
    const badRequest = { statusCode: 400, message: "Model does not support tools" };
    expect(toFailKind("model", badRequest)).toBe("request");
    // An unknown error stays "other".
    expect(toFailKind("unknown", new Error("boom"))).toBe("other");
    // A 404 unknown-model still classifies as before.
    expect(describeAiError("404 Not Found: the model was not found").kind).toBe("unknown");
    expect(toFailKind("unknown", "404 Not Found: the model was not found")).toBe("other");
    // Precedence: a 423 whose text says the quota was EXCEEDED is still a
    // credits failure (the 402 branch wins on the text, as before).
    expect(describeAiError({ statusCode: 423, message: "Quota exceeded for this month" }).kind).toBe(
      "credits",
    );
  });
});

// ─── Q1 hardening: a null checks verdict must not erase a real one ─────────

describe("finish-still-broken Q1: mergeSummaryChecksOk", () => {
  it("keeps an earlier verdict when the new round did not check", () => {
    expect(mergeSummaryChecksOk(true, null)).toBe(true);
    expect(mergeSummaryChecksOk(false, null)).toBe(false);
    expect(mergeSummaryChecksOk(null, null)).toBe(null);
    expect(mergeSummaryChecksOk(undefined, null)).toBe(null);
  });

  it("lets a real verdict always win", () => {
    expect(mergeSummaryChecksOk(true, false)).toBe(false);
    expect(mergeSummaryChecksOk(false, true)).toBe(true);
    expect(mergeSummaryChecksOk(null, true)).toBe(true);
    expect(mergeSummaryChecksOk(null, false)).toBe(false);
  });
});

// ─── Q3: drain continuation reuses the first run's sources ─────────────────

describe("finish-still-broken Q3: resumeResearchSection", () => {
  const researchPart = {
    type: "data-research",
    data: {
      sourcesFound: true,
      queries: ["best electric scooters India 2026"],
      findings: [
        {
          query: "best electric scooters India 2026",
          provider: "tavily",
          answer: null,
          results: [
            { title: "Top 5 scooters", url: "https://example.com/scooters", snippet: "Ola S1 Pro ₹1,29,999" },
            { title: "Ather Rizta", url: "https://example.com/rizta", snippet: "159 km IDC" },
          ],
        },
      ],
    },
  };

  it("returns the first run's sources as a system-prompt section", () => {
    const messages = [
      { role: "user", content: "Build a landing page for the top 5 electric scooters in India in 2026" },
      { role: "assistant", parts: [researchPart, { type: "text", text: "Research done." }] },
      { role: "user", content: "Continue the task you were given. Build the landing page." },
    ];
    const { section, findings, trimmed } = resumeResearchSection(messages, 100000);
    expect(trimmed).toBe(false);
    expect(findings).toHaveLength(1);
    expect(section).toContain("https://example.com/scooters");
    expect(section).toContain("https://example.com/rizta");
    expect(section).toContain("Research");
  });

  it("returns empty when there is no research in history", () => {
    const messages = [
      { role: "user", content: "Build a landing page" },
      { role: "assistant", parts: [{ type: "text", text: "Done." }] },
      { role: "user", content: "Continue the task you were given." },
    ];
    expect(resumeResearchSection(messages, 100000)).toEqual({ section: "", findings: [], trimmed: false });
  });

  it("ignores research from before the last real prompt", () => {
    const messages = [
      { role: "user", content: "Research electric scooters" },
      { role: "assistant", parts: [researchPart] },
      { role: "user", content: "Now build something else entirely" },
      { role: "assistant", parts: [{ type: "text", text: "Working on it." }] },
    ];
    expect(resumeResearchSection(messages, 100000).section).toBe("");
  });

  it("trims to the budget and reports it", () => {
    const messages = [
      { role: "user", content: "Build a landing page for the top 5 electric scooters in India in 2026" },
      { role: "assistant", parts: [researchPart] },
      { role: "user", content: "Continue the task you were given." },
    ];
    const { section, trimmed } = resumeResearchSection(messages, 10);
    expect(trimmed).toBe(true);
    expect(section.length).toBeLessThan(1000);
  });
});

// ─── Q2: the run-level error row carries the raw cause ─────────────────────

describe("finish-still-broken Q2: data-run-error row", () => {
  const rows = (parts: AnyPart[], live = true) => rowsFromParts(parts, live, collectActivity(parts, live));

  it("shows the raw provider error on a data-run-error part", () => {
    const raw = '{"error":{"code":423,"message":"This model has been disabled from quotas or consumption limits."}}';
    const result = rows([
      {
        type: "data-run-error",
        data: { message: "Agent chat failed, try again later.", failDetail: raw },
      } as AnyPart,
    ]);
    const row = result.find((r) => r.id === "run-error-0");
    expect(row?.status).toBe("error");
    expect(row?.detail).toContain("— raw: ");
    expect(row?.detail).toContain("423");
    expect(row?.detail).toContain("has been disabled");
  });

  it("still shows the message when there is no raw detail", () => {
    const result = rows([
      { type: "data-run-error", data: { message: "Agent chat failed, try again later." } } as AnyPart,
    ]);
    const row = result.find((r) => r.id === "run-error-0");
    expect(row?.status).toBe("error");
    expect(row?.detail).toBe("Agent chat failed, try again later.");
  });

  it("documents that tool rows carry only errorText, never raw", () => {
    const result = rows([
      {
        type: "tool-write_file",
        toolCallId: "w1",
        state: "output-error",
        input: { path: "index.html" },
        errorText: "Agent chat failed, try again later.",
      } as AnyPart,
    ]);
    const row = result.find((r) => r.kind === "tool");
    expect(row?.status).toBe("error");
    expect(row?.detail ?? "").toContain("Agent chat failed");
    expect(row?.detail ?? "").not.toContain("— raw:");
  });
});
