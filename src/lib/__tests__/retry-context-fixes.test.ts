import { describe, expect, it } from "vitest";
import { rawFailureText, terminalRetryError } from "../ai-errors";
import { keepErrorHistoryParts } from "../agent-message-parts";
import { existingResearchFromMessages, isResumeInstruction } from "../reasoning-effort";

// ─── Retry-context fixes ───────────────────────────────────────────────────
// 2026-12-05 Max live test (workspace 66ae8b12, scooter prompt): run 1 died
// mid-way on generic "Agent chat failed" with no diag detail; the retry
// ("Continue from where it stopped") lost all prior context, re-did 30
// research rounds + 15 file reads, and its research block was titled
// "React Code Splitting and Lazy Loading Best Practices (2026)" — a wrong
// topic for a scooter landing page.

// ─── Q3a: the "Continue from where it stopped" chip is a resume instruction
describe("isResumeInstruction", () => {
  it("treats the failed-run follow-up chip as a resume instruction", () => {
    expect(isResumeInstruction("Continue from where it stopped")).toBe(true);
  });

  it("still recognises the drain and guardian resume instructions", () => {
    expect(isResumeInstruction("Continue the task you were given")).toBe(true);
    expect(isResumeInstruction("[Continuing an interrupted run — round 2]")).toBe(true);
  });

  it("does not treat a real prompt as a resume instruction", () => {
    expect(
      isResumeInstruction(
        "Build a landing page for the top 5 electric scooters in India in 2026",
      ),
    ).toBe(false);
    expect(isResumeInstruction("")).toBe(false);
    expect(isResumeInstruction("Continue building the checkout page")).toBe(false);
  });
});

// ─── Q3c: reuse the first run's research instead of re-researching ────────
const SCOOTER_RESEARCH = {
  type: "data-research",
  data: {
    sourcesFound: true,
    queries: ["top electric scooters India 2026 prices", "Ather 450X price range"],
    findings: [
      {
        query: "top electric scooters India 2026 prices",
        provider: "tavily",
        answer: "Ather 450X starts at ₹1,58,578.",
        results: [
          { title: "Ather 450X price", url: "https://example.com/ather", snippet: "₹1,58,578" },
          { title: "Ola S1 Pro", url: "https://example.com/ola", snippet: "₹1,44,999" },
        ],
      },
    ],
  },
};

function userMsg(text: string) {
  return { role: "user", parts: [{ type: "text", text }] };
}

describe("existingResearchFromMessages", () => {
  it("returns null when the history has no research block", () => {
    expect(existingResearchFromMessages([userMsg("Build a scooter page")])).toBeNull();
    expect(existingResearchFromMessages([])).toBeNull();
  });

  it("reuses the first run's sources on a regenerate retry", () => {
    const out = existingResearchFromMessages([
      userMsg("Build a landing page for the top 5 electric scooters in India in 2026"),
      { role: "assistant", parts: [SCOOTER_RESEARCH, { type: "text", text: "Agent chat failed" }] },
    ]);
    expect(out).not.toBeNull();
    expect(out!.findings).toHaveLength(1);
    expect(out!.findings[0].query).toBe("top electric scooters India 2026 prices");
    expect(out!.findings[0].results).toHaveLength(2);
    expect(out!.findings[0].results[0].url).toBe("https://example.com/ather");
    expect(out!.queries).toEqual([
      "top electric scooters India 2026 prices",
      "Ather 450X price range",
    ]);
  });

  it("reuses research after a chip retry too (research follows the prompt)", () => {
    const out = existingResearchFromMessages([
      userMsg("Build a landing page for the top 5 electric scooters in India in 2026"),
      { role: "assistant", parts: [SCOOTER_RESEARCH] },
      userMsg("Continue from where it stopped"),
    ]);
    expect(out).not.toBeNull();
    expect(out!.findings[0].results[0].title).toBe("Ather 450X price");
  });

  it("ignores a no-sources block (sourcesFound false)", () => {
    const out = existingResearchFromMessages([
      userMsg("Build a scooter page"),
      {
        role: "assistant",
        parts: [
          {
            type: "data-research",
            data: { sourcesFound: false, queries: ["scooters"], findings: [] },
          },
        ],
      },
    ]);
    expect(out).toBeNull();
  });

  it("never reuses research from an earlier, different request", () => {
    const out = existingResearchFromMessages([
      userMsg("Build a landing page for the top 5 electric scooters in India in 2026"),
      { role: "assistant", parts: [SCOOTER_RESEARCH] },
      userMsg("Now build me a checkout page instead"),
    ]);
    expect(out).toBeNull();
  });

  it("takes the newest research block when two exist for the same request", () => {
    const newer = {
      type: "data-research",
      data: {
        sourcesFound: true,
        queries: ["TVS iQube ST price 2026"],
        findings: [
          {
            query: "TVS iQube ST price 2026",
            provider: "tavily",
            answer: null,
            results: [
              { title: "TVS iQube ST", url: "https://example.com/tvs", snippet: "₹1,10,373" },
            ],
          },
        ],
      },
    };
    const out = existingResearchFromMessages([
      userMsg("Build a scooter page"),
      { role: "assistant", parts: [SCOOTER_RESEARCH] },
      { role: "assistant", parts: [newer] },
    ]);
    expect(out!.findings[0].query).toBe("TVS iQube ST price 2026");
  });

  it("drops malformed findings and results instead of repairing them", () => {
    const out = existingResearchFromMessages([
      userMsg("Build a scooter page"),
      {
        role: "assistant",
        parts: [
          {
            type: "data-research",
            data: {
              sourcesFound: true,
              queries: ["scooters"],
              findings: [
                { query: "", provider: "tavily", results: [] },
                {
                  query: "real query",
                  provider: "tavily",
                  answer: null,
                  results: [
                    { title: "", url: "https://example.com/empty" },
                    { title: "Good", url: "https://example.com/good", snippet: "ok" },
                    { title: "No URL" },
                  ],
                },
              ],
            },
          },
        ],
      },
    ]);
    expect(out).not.toBeNull();
    expect(out!.findings).toHaveLength(1);
    expect(out!.findings[0].query).toBe("real query");
    expect(out!.findings[0].results).toHaveLength(1);
    expect(out!.findings[0].results[0].url).toBe("https://example.com/good");
  });

  it("returns null when every finding is malformed", () => {
    const out = existingResearchFromMessages([
      userMsg("Build a scooter page"),
      {
        role: "assistant",
        parts: [
          {
            type: "data-research",
            data: {
              sourcesFound: true,
              queries: ["scooters"],
              findings: [{ query: "q", provider: "tavily", results: [{ title: "x" }] }],
            },
          },
        ],
      },
    ]);
    expect(out).toBeNull();
  });
});

// ─── Q2: an errored round keeps its completed tool calls in history ───────
describe("keepErrorHistoryParts", () => {
  const parts = [
    { type: "data-run-error", data: { message: "Agent chat failed" } },
    { type: "text", text: "Agent chat failed, try again later." },
    { type: "data-research", data: { sourcesFound: true, findings: [] } },
    { type: "reasoning", text: "plan: build the page" },
    {
      type: "tool-build_website",
      toolCallId: "c1",
      state: "output-available",
      output: { written: true },
    },
    {
      type: "tool-write_file",
      toolCallId: "c2",
      state: "output-available",
      output: { written: true, path: "index.html" },
    },
    {
      type: "tool-write_file",
      toolCallId: "c3",
      state: "output-error",
      output: null,
    },
    { type: "tool-read_file", toolCallId: "c4", state: "input-available" },
    { type: "tool-read_file", toolCallId: "c5", state: "input-streaming" },
    { type: "tool-web_search", toolCallId: "c6" },
    { type: "step-start" },
  ];

  it("keeps research, reasoning, and completed tool calls", () => {
    const kept = keepErrorHistoryParts(parts);
    expect(kept.map((p) => p.type)).toEqual([
      "data-research",
      "reasoning",
      "tool-build_website",
      "tool-write_file",
      "tool-write_file",
    ]);
    expect(kept.map((p) => p.toolCallId ?? null)).toEqual([null, null, "c1", "c2", "c3"]);
  });

  it("drops dangling tool calls (no output yet) and prose/error parts", () => {
    const kept = keepErrorHistoryParts(parts);
    expect(kept.some((p) => p.toolCallId === "c4")).toBe(false);
    expect(kept.some((p) => p.toolCallId === "c5")).toBe(false);
    expect(kept.some((p) => p.toolCallId === "c6")).toBe(false);
    expect(kept.some((p) => p.type === "text")).toBe(false);
    expect(kept.some((p) => p.type === "data-run-error")).toBe(false);
    expect(kept.some((p) => p.type === "step-start")).toBe(false);
  });

  it("returns [] for empty or non-part input", () => {
    expect(keepErrorHistoryParts([])).toEqual([]);
    expect(keepErrorHistoryParts(null as never)).toEqual([]);
    expect(keepErrorHistoryParts([null, { type: 42 }] as never)).toEqual([]);
  });
});

// ─── Q1: the raw failure text behind a stream error ───────────────────────
describe("rawFailureText", () => {
  it("returns the error message for a plain Error", () => {
    expect(rawFailureText(new Error("boom"))).toBe("boom");
  });

  it("joins the nested responseBody with the message", () => {
    const err = new Error("request failed");
    (err as unknown as Record<string, unknown>).responseBody =
      '{"status":400,"error":"bad request"}';
    expect(rawFailureText(err)).toBe('{"status":400,"error":"bad request"} request failed');
  });

  it("stringifies non-Error values and caps at 600 chars", () => {
    expect(rawFailureText("plain string")).toBe("plain string");
    const long = "x".repeat(1000);
    expect(rawFailureText(new Error(long)).length).toBe(600);
    // An empty error object is itself the diagnosis — never silently "".
    expect(rawFailureText(undefined)).toBe("stream failed with no error object");
  });
});

describe("terminalRetryError", () => {
  it("returns the message unchanged when there is no raw detail", () => {
    expect(terminalRetryError("Agent chat failed, try again later.")).toBe(
      "Agent chat failed, try again later.",
    );
    expect(terminalRetryError("Agent chat failed", null)).toBe("Agent chat failed");
    expect(terminalRetryError("Agent chat failed", "   ")).toBe("Agent chat failed");
  });

  it("appends the sanitized raw detail when the retry signal carried it", () => {
    expect(
      terminalRetryError(
        "Agent chat failed, try again later.",
        "maximum context length is 24000 tokens",
      ),
    ).toBe("Agent chat failed, try again later. — raw: maximum context length is 24000 tokens");
  });

  it("caps the raw detail at 200 chars", () => {
    const out = terminalRetryError("Agent chat failed", "y".repeat(500));
    expect(out).toBe(`Agent chat failed — raw: ${"y".repeat(200)}`);
  });
});
