// Research-loop fixes (2026-12-05): a Max run on the scooter prompt
// survived failures via the keeper chain but looped ~15 min on research
// and reads, wrote only a bare index.html shell, and never finished.
// Root causes, each proven in code:
//   (1) ?diag=1 never activated diagnostics: the dashboard carries the
//       flag as the boolean `true` (diag=true in the URL) but hasDiagFlag
//       checked for the exact string "1" — so the whole run showed no
//       provider name, status code or raw error anywhere.
//   (2) researchWeb was flaky across runs: Google grounded search has no
//       timeout and can eat the whole 60s research budget (the deadline
//       is only checked BETWEEN queries); Tavily's fetch has no timeout
//       and a non-ok response (e.g. 429 rate limit) silently collapses to
//       empty results; and a Google answer with ZERO grounding sources
//       returned early without ever trying Tavily, so the run got facts
//       it could not cite and the model kept re-searching.
//   (3) the no-progress stop was defeated two ways: a transient failure
//       RESET the counter to 0 (so silent (1/2) -> transient -> silent
//       (1/2) -> ... never reached (2/2)), and generate_image counted
//       as a work tool although it persists no file, runs no check and
//       no command.
//   (4) the Max capabilityBlock told the model to "Research EVERYTHING
//       relevant with web_search before and during the build" with no
//       bound and no stop condition — so with the forced research pass
//       returning "no live sources", the model called web_search 25 times
//       chasing grounding it could never get.
//   (5) the empty-build nudge assumed build_website had failed and sent
//       the model to write_file one file at a time — the one tool whose
//       all-or-nothing generation loses the whole file when a stream is
//       cut — instead of build_website, which persists each file the
//       moment it is generated.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasDiagFlag, diagSearchValue } from "../diag-flag";
import {
  nextNoProgressRounds,
  shouldStopForNoProgress,
  isWorkTool,
  countWorkActions,
  emptyBuildContinueInstruction,
} from "../run-health";
import { capabilityBlock } from "../reasoning-effort";

// ---- Fix 1: the carried diag flag must activate diagnostics -----------
describe("hasDiagFlag (Fix 1: diag=true activates diagnostics)", () => {
  it("accepts the dashboard-carried boolean form diag=true", () => {
    expect(hasDiagFlag("?fresh=true&diag=true")).toBe(true);
    expect(hasDiagFlag("?diag=true")).toBe(true);
  });

  it("still accepts the hand-typed form diag=1", () => {
    expect(hasDiagFlag("?diag=1")).toBe(true);
    expect(hasDiagFlag("?fresh=true&diag=1")).toBe(true);
  });

  it("is case-insensitive and trims", () => {
    expect(hasDiagFlag("?diag=True")).toBe(true);
    expect(hasDiagFlag("?diag=TRUE")).toBe(true);
  });

  it("rejects diag off / absent", () => {
    expect(hasDiagFlag("?diag=0")).toBe(false);
    expect(hasDiagFlag("?diag=false")).toBe(false);
    expect(hasDiagFlag("?fresh=true")).toBe(false);
    expect(hasDiagFlag("")).toBe(false);
  });

  it("diagSearchValue carries the flag for both accepted forms", () => {
    expect(diagSearchValue("?diag=1")).toBe(true);
    expect(diagSearchValue("?diag=true")).toBe(true);
    expect(diagSearchValue("?diag=0")).toBe(undefined);
    expect(diagSearchValue("")).toBe(undefined);
  });
});

// ---- Fix 2: researchWeb falls through to Tavily when Google has no sources
// The Google client is a dynamic import of a package the harness does not
// install; vitest intercepts it with the factory below, and the Tavily
// search is mocked at the module boundary.
const googleMock = {
  response: null as unknown,
  error: null as unknown,
};
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = {
      generateContent: async () => {
        if (googleMock.error) throw googleMock.error;
        return googleMock.response;
      },
    };
  },
}));

const tavilyMock = {
  answer: null as string | null,
  results: [] as Array<{ title: string; url: string; snippet: string }>,
};
vi.mock("@/lib/agent-ai.server", () => ({
  tavilySearch: async () => ({
    answer: tavilyMock.answer,
    results: tavilyMock.results,
  }),
}));

import { researchWeb } from "../research.server";

function googleResponse(answer: string, chunks: Array<{ uri: string; title: string }>) {
  return {
    text: answer,
    candidates: [
      {
        groundingMetadata: {
          groundingChunks: chunks.map((c) => ({ web: { uri: c.uri, title: c.title } })),
        },
      },
    ],
  };
}

describe("researchWeb (Fix 2: no citable sources must not skip Tavily)", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    googleMock.response = null;
    googleMock.error = null;
    tavilyMock.answer = null;
    tavilyMock.results = [];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("merges a Google answer with Tavily sources when Google has none", async () => {
    googleMock.response = googleResponse("Ola S1 Pro costs Rs 1.4 lakh.", []);
    tavilyMock.answer = "Tavily answer";
    tavilyMock.results = [
      { title: "Ola S1 Pro price", url: "https://example.com/ola", snippet: "Rs 1.4 lakh" },
      { title: "Ather 450X", url: "https://example.com/ather", snippet: "Rs 1.5 lakh" },
    ];
    const out = await researchWeb("top electric scooters India 2026 prices", 6);
    expect(out.provider).toBe("tavily");
    expect(out.answer).toBe("Ola S1 Pro costs Rs 1.4 lakh.");
    expect(out.results).toHaveLength(2);
    expect(out.results[0]?.url).toBe("https://example.com/ola");
  });

  it("returns Google directly when Google already has citable sources", async () => {
    googleMock.response = googleResponse("Prices here.", [
      { uri: "https://example.com/bike", title: "Bike prices" },
    ]);
    tavilyMock.results = [
      { title: "Tavily result", url: "https://example.com/tavily", snippet: "x" },
    ];
    const out = await researchWeb("top electric scooters India 2026 prices", 6);
    expect(out.provider).toBe("google");
    expect(out.results).toHaveLength(1);
    expect(out.results[0]?.url).toBe("https://example.com/bike");
  });

  it("falls back to the Google answer alone when Tavily also has nothing", async () => {
    googleMock.response = googleResponse("Ola S1 Pro costs Rs 1.4 lakh.", []);
    const out = await researchWeb("top electric scooters India 2026 prices", 6);
    expect(out.provider).toBe("google");
    expect(out.answer).toBe("Ola S1 Pro costs Rs 1.4 lakh.");
    expect(out.results).toHaveLength(0);
  });

  it("reports no live sources only when both providers return nothing", async () => {
    googleMock.error = new Error("grounding failed");
    const out = await researchWeb("top electric scooters India 2026 prices", 6);
    expect(out.provider).toBe("none");
    expect(out.results).toHaveLength(0);
    expect(out.error).toMatch(/No live search provider/);
  });

  it("uses Tavily alone when Google fails outright", async () => {
    googleMock.error = new Error("grounding failed");
    tavilyMock.results = [
      { title: "TVS iQube", url: "https://example.com/iqube", snippet: "range 100 km" },
    ];
    const out = await researchWeb("top electric scooters India 2026 prices", 6);
    expect(out.provider).toBe("tavily");
    expect(out.results).toHaveLength(1);
  });
});

// ---- Fix 3: the no-progress counter must survive transient rounds ------
describe("nextNoProgressRounds (Fix 3: transient failure pauses, not resets)", () => {
  const silent = { actions: 0, files: 0, commands: 0 };

  it("a transient round leaves the counter where it was", () => {
    expect(
      nextNoProgressRounds({ ...silent, transientFailure: true, current: 1 }),
    ).toBe(1);
    expect(
      nextNoProgressRounds({ ...silent, transientFailure: true, current: 0 }),
    ).toBe(0);
  });

  it("the observed 13:36 sequence now reaches (2/2) and stops", () => {
    // Round A: silent -> (1/2). Round B: transient failure -> stays 1.
    // Round C: silent again -> (2/2) -> the run stops instead of looping.
    let n = 0;
    n = nextNoProgressRounds({ ...silent, transientFailure: false, current: n });
    expect(n).toBe(1);
    expect(shouldStopForNoProgress(n)).toBe(false);
    n = nextNoProgressRounds({ ...silent, transientFailure: true, current: n });
    expect(n).toBe(1);
    n = nextNoProgressRounds({ ...silent, transientFailure: false, current: n });
    expect(n).toBe(2);
    expect(shouldStopForNoProgress(n)).toBe(true);
  });

  it("real work still resets the counter even if the stream died after it", () => {
    expect(
      nextNoProgressRounds({
        actions: 1,
        files: 1,
        commands: 0,
        transientFailure: true,
        current: 1,
      }),
    ).toBe(0);
    expect(
      nextNoProgressRounds({ ...silent, actions: 1, transientFailure: false, current: 1 }),
    ).toBe(0);
  });

  it("a genuinely silent round still increments", () => {
    expect(
      nextNoProgressRounds({ ...silent, transientFailure: false, current: 0 }),
    ).toBe(1);
  });
});

describe("WORK_TOOL_NAMES (Fix 3: generate_image is not build progress)", () => {
  it("generate_image no longer counts as a work tool", () => {
    expect(isWorkTool("generate_image")).toBe(false);
    expect(countWorkActions(["web_search", "generate_image", "read_file"])).toBe(0);
    expect(countWorkActions(["generate_image", "generate_image"])).toBe(0);
  });

  it("real work tools still count", () => {
    expect(isWorkTool("write_file")).toBe(true);
    expect(isWorkTool("build_website")).toBe(true);
    expect(isWorkTool("run_checks")).toBe(true);
    expect(isWorkTool("run_command")).toBe(true);
    expect(countWorkActions(["web_search", "write_file", "read_file"])).toBe(1);
  });

  it("reads and searches still do not count", () => {
    expect(isWorkTool("read_file")).toBe(false);
    expect(isWorkTool("web_search")).toBe(false);
    expect(isWorkTool("browse_website")).toBe(false);
    expect(isWorkTool("list_files")).toBe(false);
  });
});

// ---- Fix 4: the research mandate must be bounded ------------------------
describe("capabilityBlock (Fix 4: web_search is bounded, with a stop rule)", () => {
  it("on Max it still mandates research but bounds re-searching", () => {
    const block = capabilityBlock("max");
    expect(block).toContain("Research EVERYTHING");
    expect(block).toContain("web_search");
    expect(block).toContain("do NOT re-research");
    expect(block).toContain("a few calls at most");
    expect(block).toContain("two web searches in a row");
    expect(block).toContain("STOP searching");
    expect(block).toContain("build from the request alone");
  });

  it("on High it carries the same bound", () => {
    const block = capabilityBlock("expert");
    expect(block).toContain("do NOT re-research");
    expect(block).toContain("STOP searching");
    expect(block).toContain("two web searches in a row");
  });

  it("Low/Medium are still untouched", () => {
    expect(capabilityBlock("standard")).toBe("");
    expect(capabilityBlock("deep")).toBe("");
  });
});

// ---- Fix 5: the empty-build nudge leads with build_website --------------
describe("emptyBuildContinueInstruction (Fix 5: build_website first)", () => {
  it("leads with build_website, not write_file", () => {
    const text = emptyBuildContinueInstruction();
    expect(text).toContain("ZERO files written");
    expect(text.indexOf("build_website")).toBeGreaterThan(-1);
    expect(text.indexOf("build_website")).toBeLessThan(text.indexOf("write_file"));
    expect(text).toContain("saves each one to the project the moment it is generated");
  });

  it("keeps write_file as the fallback, in file order, with the task guard", () => {
    const text = emptyBuildContinueInstruction();
    expect(text).toContain("Only if build_website already failed in this run");
    expect(text).toContain(
      "site.json first, then index.html, then css/styles.css, js/data.js and js/app.js, then the pages under pages/",
    );
    expect(text).toContain("Do not mark your tasks done until the files exist");
  });
});
