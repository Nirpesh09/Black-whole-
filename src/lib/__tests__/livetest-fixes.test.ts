// Live-test fixes (2026-12-05 Max run): research block visibility, read-loop
// termination, resume detection, and user-message persistence.
// Pure-logic coverage for the fixes; the server/client wiring is verified by
// parse checks and the live test that follows the push.
import { describe, expect, it } from "vitest";
import {
  isResumeInstruction,
  buildResearchData,
  shouldPersistUserMessage,
  NO_RESEARCH_SOURCES_NOTE,
  type ResearchFinding,
} from "../reasoning-effort";
import {
  isWorkTool,
  countWorkActions,
  nextNoProgressRounds,
  shouldStopForNoProgress,
} from "../run-health";
import {
  latestResearchData,
  latestWrittenFileKey,
} from "../agent-message-parts";

const CONTINUE_PREAMBLE =
  "Continue the task you were given. You stopped before completing it — pick up exactly where you left off in the conversation above and finish everything: act on your analysis, complete the build, verify it, and summarize what you did. Do not restart from scratch and do not repeat work that is already done. If everything requested is genuinely already complete, say so plainly.";
const RESUME_PREAMBLE =
  "[Continuing an interrupted run — do not start over and do not redo completed steps. What had already been accomplished:\n• ✓ Finished — 3 files changed · 0 commands\nFirst verify the current state of the project files, then continue the work from where it stopped. If the latest user message gives a new instruction, follow it in the context of what is already built.]";

describe("isResumeInstruction", () => {
  it("recognises the drain continuation nudge", () => {
    expect(isResumeInstruction(CONTINUE_PREAMBLE)).toBe(true);
  });
  it("recognises the guardian resume preamble", () => {
    expect(isResumeInstruction(RESUME_PREAMBLE)).toBe(true);
  });
  it("does not flag a real user prompt", () => {
    expect(
      isResumeInstruction(
        "Build a landing page for the top 5 electric scooters in India in 2026 with their real current prices, range and top speed.",
      ),
    ).toBe(false);
  });
  it("does not flag empty text", () => {
    expect(isResumeInstruction("")).toBe(false);
    expect(isResumeInstruction("   ")).toBe(false);
  });
  it("does not flag a prompt that merely mentions continuing", () => {
    expect(isResumeInstruction("Continue the design with a darker hero.")).toBe(false);
  });
});

describe("buildResearchData", () => {
  const findings: ResearchFinding[] = [
    {
      query: "Ather 450X Gen 3 price India 2026",
      provider: "tavily",
      answer: "The Ather 450X Gen 3 starts at ₹1.47 lakh.",
      results: [
        {
          title: "Ather 450X Price",
          url: "https://www.atherenergy.com/450x",
          snippet: "Starting at ₹1.47 lakh",
        },
        {
          title: "Ather 450X review",
          url: "https://example.com/ather-review",
          snippet: "",
        },
      ],
    },
    {
      query: "TVS iQube ST price India 2026",
      provider: "google",
      answer: null,
      results: [
        { title: "TVS iQube", url: "https://www.tvsmotor.com/iqube", snippet: "₹1.57 lakh" },
      ],
    },
  ];

  it("keeps real source URLs and marks sources found", () => {
    const data = buildResearchData(findings, findings.map((f) => f.query));
    expect(data.sourcesFound).toBe(true);
    expect(data.note).toBeNull();
    expect(data.findings).toHaveLength(2);
    expect(data.findings[0]?.results[0]?.url).toBe("https://www.atherenergy.com/450x");
    expect(data.findings[1]?.results[0]?.url).toBe("https://www.tvsmotor.com/iqube");
    expect(data.queries).toEqual([
      "Ather 450X Gen 3 price India 2026",
      "TVS iQube ST price India 2026",
    ]);
  });

  it("reports no sources honestly and invents no URLs", () => {
    const data = buildResearchData([], ["Ather 450X Gen 3 price India 2026"]);
    expect(data.sourcesFound).toBe(false);
    expect(data.note).toBe(NO_RESEARCH_SOURCES_NOTE);
    expect(data.findings).toEqual([]);
    expect(JSON.stringify(data)).not.toContain("http");
  });
});

describe("shouldPersistUserMessage", () => {
  it("never persists a continuation instruction", () => {
    expect(
      shouldPersistUserMessage({
        id: "user-1796435505019",
        text: CONTINUE_PREAMBLE,
        hasRecentIdentical: false,
      }),
    ).toBe(false);
  });
  it("never persists a guardian resume instruction", () => {
    expect(
      shouldPersistUserMessage({ id: undefined, text: RESUME_PREAMBLE, hasRecentIdentical: false }),
    ).toBe(false);
  });
  it("persists a fresh client send even when the text matches an earlier turn", () => {
    expect(
      shouldPersistUserMessage({
        id: "user-1796435505019",
        text: "Build a landing page",
        hasRecentIdentical: true,
      }),
    ).toBe(true);
  });
  it("skips a history-id message whose identical row already exists", () => {
    expect(
      shouldPersistUserMessage({
        id: "3f6e0acec-acd0-47a7-9c46-96f2a115d7a4",
        text: "Build a landing page",
        hasRecentIdentical: true,
      }),
    ).toBe(false);
  });
  it("persists a history-id message with no recent identical row", () => {
    expect(
      shouldPersistUserMessage({
        id: "3f6e0acec-acd0-47a7-9c46-96f2a115d7a4",
        text: "Build a landing page",
        hasRecentIdentical: false,
      }),
    ).toBe(true);
  });
  it("skips an id-less message whose identical row already exists", () => {
    expect(
      shouldPersistUserMessage({
        id: undefined,
        text: "Build a landing page",
        hasRecentIdentical: true,
      }),
    ).toBe(false);
  });
});

describe("work-tool counting (read loop)", () => {
  it("reads and searches are not work", () => {
    for (const name of [
      "read_file",
      "list_files",
      "read_sandbox_file",
      "project_map",
      "search_code",
      "find_references",
      "web_search",
      "tavily_search",
      "browser_open",
      "browse_website",
      "fetch_url",
      "review_brief",
      "propose_plan",
      "update_tasks",
      "ask_clarification",
      "use_skills",
      "github_read_repository",
    ]) {
      expect(isWorkTool(name)).toBe(false);
    }
    expect(isWorkTool(null)).toBe(false);
    expect(isWorkTool(undefined)).toBe(false);
    expect(isWorkTool("")).toBe(false);
  });

  it("writes, checks and commands are work", () => {
    for (const name of [
      "write_file",
      "apply_patch",
      "build_website",
      "run_checks",
      "verify_preview",
      "run_command",
      "run_tests",
      "install_packages",
      "run_dev_server",
      // NOTE: generate_image was here until 2026-12-05. It persists no
      // file, runs no check and no command, so a round that only
      // generated an image kept resetting the no-progress counter while
      // zero files were written. See research-loop-fixes.test.ts.
    ]) {
      expect(isWorkTool(name)).toBe(true);
    }
  });

  it("a read-only round counts zero work actions", () => {
    // The 2026-12-05 Max live test: 58 read_file stages in one round.
    expect(
      countWorkActions(Array.from({ length: 58 }, () => "read_file")),
    ).toBe(0);
    expect(countWorkActions(["read_file", "list_files", "web_search"])).toBe(0);
    expect(countWorkActions(["read_file", "write_file", "read_file"])).toBe(1);
    expect(countWorkActions(["run_checks", "verify_preview"])).toBe(2);
  });

  it("two consecutive read-only rounds stop the run", () => {
    const silent = { files: 0, commands: 0, transientFailure: false };
    const afterFirst = nextNoProgressRounds({ ...silent, actions: 0, current: 0 });
    expect(afterFirst).toBe(1);
    expect(shouldStopForNoProgress(afterFirst)).toBe(false);
    const afterSecond = nextNoProgressRounds({ ...silent, actions: 0, current: afterFirst });
    expect(afterSecond).toBe(2);
    expect(shouldStopForNoProgress(afterSecond)).toBe(true);
  });

  it("a round with a work action resets the silent counter", () => {
    expect(
      nextNoProgressRounds({
        actions: 1,
        files: 0,
        commands: 0,
        transientFailure: false,
        current: 1,
      }),
    ).toBe(0);
  });
});

describe("agent-message-parts helpers", () => {
  it("latestResearchData finds the newest data-research part", () => {
    const parts = [
      { type: "reasoning", text: "thinking…" },
      { type: "data-research", data: { sourcesFound: false, note: "none yet" } },
      { type: "text", text: "hello" },
      {
        type: "data-research",
        data: {
          sourcesFound: true,
          findings: [{ query: "q", results: [{ url: "https://example.com" }] }],
        },
      },
    ];
    const data = latestResearchData(parts) as { sourcesFound?: boolean } | null;
    expect(data?.sourcesFound).toBe(true);
  });

  it("latestResearchData returns null without a research part", () => {
    expect(latestResearchData([{ type: "reasoning", text: "x" }])).toBeNull();
    expect(latestResearchData([])).toBeNull();
  });

  it("latestWrittenFileKey finds the newest successful write_file output", () => {
    const messages = [
      {
        id: "m1",
        role: "assistant",
        parts: [
          {
            type: "tool-write_file",
            state: "output-available",
            toolCallId: "c1",
            output: { written: true, path: "index.html" },
          },
        ],
      },
      {
        id: "m2",
        role: "assistant",
        parts: [
          {
            type: "tool-read_file",
            state: "output-available",
            toolCallId: "c2",
            output: { content: "..." },
          },
        ],
      },
      {
        id: "m3",
        role: "assistant",
        parts: [
          {
            type: "tool-write_file",
            state: "output-available",
            toolCallId: "c3",
            output: { written: true, path: "styles.css" },
          },
        ],
      },
    ];
    expect(latestWrittenFileKey(messages)).toBe("m3:c3");
  });

  it("latestWrittenFileKey ignores failed or in-flight writes", () => {
    const messages = [
      {
        id: "m1",
        role: "assistant",
        parts: [
          {
            type: "tool-write_file",
            state: "output-error",
            toolCallId: "c1",
            output: { written: false },
          },
          { type: "tool-write_file", state: "input-available", toolCallId: "c2" },
        ],
      },
    ];
    expect(latestWrittenFileKey(messages)).toBeNull();
    expect(latestWrittenFileKey([])).toBeNull();
  });
});
