// Post-build fixes (2026-12-05): after commit 578d5de4 the Max scooter run
// built the page and the preview rendered, but it never finished: the first
// run still died ~90s after research, the retry's research found zero
// sources, the run looped on research AFTER all tasks were done, only
// index.html showed in the Files panel, and diag still showed nothing.
// Root causes, each proven in code:
//   Q1: a "does not support tools" 400 burns all 6 attempts on the same
//       huge prompt shape — the "too big" relief never fires on it, so the
//       run dies without ever trying the essential-tools subset.
//   Q2: the 60s research deadline was set BEFORE query-gen (2 candidates
//       x 60s timeout), so slow query-gen left zero time for any search
//       and the run reported "no live sources" with no search attempted.
//   Q3: (a) the no-progress counter paused on ANY transient failure, so a
//       research round that searched for minutes and then died on a
//       stream error never advanced it; (b) the drain had no "tasks done
//       + checks passed + files exist -> finish" transition for
//       normalBuilder runs, so a round that died transiently after the
//       build was done could only retry into another research loop.
//   Q4: the Files panel was fed only by foreground build_website outputs
//       (onSite); the drain's filesTouched never saw build_website files,
//       so background runs showed only a single index.html.
//   Q5: BuildChat sent diag only for the exact string "1", but the URL
//       carries diag=true — so the run body never had diag:true and
//       failDetail was null on every error path; guardian resumes also
//       rebuilt the body without reasoning/diag.
//
// The route/client wiring (build-chat relief, drain transitions, the
// BuildChat diag send site, the files query) is verified by parse check
// + live test, as before — the route modules are not importable in this
// harness. Everything testable here is tested here.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isUnsupportedToolsError } from "../ai-errors";
import { nextNoProgressRounds, shouldStopForNoProgress } from "../run-health";
import { isCompleteBuildRun, isTerminalBuildReport } from "../agent-build-completion";
import { hasDiagFlag } from "../diag-flag";

// ---- Q1: "does not support tools" is a relief-able request shape -------
describe("isUnsupportedToolsError (Q1: tools-subset relief trigger)", () => {
  it("matches the provider phrasings for tool support", () => {
    expect(isUnsupportedToolsError("400 Bad Request: the model does not support tools")).toBe(
      true,
    );
    expect(
      isUnsupportedToolsError("The model does not support tool calling with this request"),
    ).toBe(true);
    expect(isUnsupportedToolsError("tool calling is not supported for this model")).toBe(true);
    expect(isUnsupportedToolsError("tools are not supported")).toBe(true);
    expect(isUnsupportedToolsError("unsupported function calling")).toBe(true);
  });

  it("does not match unknown-model, capacity or generic failures", () => {
    expect(isUnsupportedToolsError("404 unknown model: foo-bar does not exist")).toBe(false);
    expect(isUnsupportedToolsError("model_not_found")).toBe(false);
    expect(isUnsupportedToolsError("429 rate limited, try again later")).toBe(false);
    expect(isUnsupportedToolsError("The AI service is temporarily out of capacity")).toBe(false);
    expect(isUnsupportedToolsError("")).toBe(false);
  });
});

// ---- Q3(a): a transient round that acted must advance the counter ------
describe("nextNoProgressRounds (Q3: transient after acting counts)", () => {
  const silent = { actions: 0, files: 0, commands: 0 };

  it("a transient round that never acted still pauses (Spider-Verse protection)", () => {
    expect(
      nextNoProgressRounds({ ...silent, transientFailure: true, current: 1 }),
    ).toBe(1);
    expect(
      nextNoProgressRounds({ ...silent, transientFailure: true, current: 1, hadToolCalls: false }),
    ).toBe(1);
  });

  it("a transient round that acted increments instead of pausing", () => {
    expect(
      nextNoProgressRounds({ ...silent, transientFailure: true, current: 1, hadToolCalls: true }),
    ).toBe(2);
  });

  it("real work still resets even when the stream died after it", () => {
    expect(
      nextNoProgressRounds({
        actions: 1,
        files: 0,
        commands: 0,
        transientFailure: true,
        current: 1,
        hadToolCalls: true,
      }),
    ).toBe(0);
  });

  it("the observed 15:13 post-build sequence now reaches (2/2) and stops", () => {
    // Tasks done at ~6m39s; the next round researched then died on a
    // stream error (transient, but it acted), the round after researched
    // again. Under the old pause-on-any-transient rule the counter sat
    // at (1/2) forever; now the acting transient round advances it.
    let n = 0;
    n = nextNoProgressRounds({ ...silent, transientFailure: false, current: n }); // silent round -> 1
    expect(n).toBe(1);
    n = nextNoProgressRounds({
      ...silent,
      transientFailure: true,
      current: n,
      hadToolCalls: true,
    }); // research round that acted, then died -> 2
    expect(n).toBe(2);
    expect(shouldStopForNoProgress(n)).toBe(true);
  });
});

// ---- Q3(b): tasks done + checks passed + files exist -> finish ----------
describe("isCompleteBuildRun (Q3: the missing finish transition)", () => {
  const done7 = Array.from({ length: 7 }, (_, i) => ({ title: `task ${i + 1}`, status: "done" }));
  const files = [{ path: "index.html" }, { path: "styles.css" }, { path: "script.js" }];

  it("finishes when every task is done, checks passed, and files exist", () => {
    expect(
      isCompleteBuildRun({ tasks: done7, checksOk: true, projectFiles: files }),
    ).toBe(true);
  });

  it("skipped tasks count as closed", () => {
    expect(
      isCompleteBuildRun({
        tasks: [...done7.slice(0, 6), { title: "t7", status: "skipped" }],
        checksOk: true,
        projectFiles: files,
      }),
    ).toBe(true);
  });

  it("does not finish while any task is still pending or running", () => {
    expect(
      isCompleteBuildRun({
        tasks: [...done7.slice(0, 6), { title: "t7", status: "pending" }],
        checksOk: true,
        projectFiles: files,
      }),
    ).toBe(false);
    expect(
      isCompleteBuildRun({
        tasks: [...done7.slice(0, 6), { title: "t7", status: "running" }],
        checksOk: true,
        projectFiles: files,
      }),
    ).toBe(false);
  });

  it("does not finish on a failed task", () => {
    expect(
      isCompleteBuildRun({
        tasks: [...done7.slice(0, 6), { title: "t7", status: "failed" }],
        checksOk: true,
        projectFiles: files,
      }),
    ).toBe(false);
  });

  it("does not finish without a real passing checks verdict", () => {
    expect(isCompleteBuildRun({ tasks: done7, checksOk: null, projectFiles: files })).toBe(false);
    expect(isCompleteBuildRun({ tasks: done7, checksOk: false, projectFiles: files })).toBe(false);
  });

  it("does not finish with no tasks or no files", () => {
    expect(isCompleteBuildRun({ tasks: [], checksOk: true, projectFiles: files })).toBe(false);
    expect(isCompleteBuildRun({ tasks: done7, checksOk: true, projectFiles: [] })).toBe(false);
    expect(isCompleteBuildRun({ tasks: done7, checksOk: true, projectFiles: null })).toBe(false);
  });

  it("does not change the terminal-report rule (failed tasks / failed checks)", () => {
    expect(
      isTerminalBuildReport(
        [...done7.slice(0, 6), { title: "t7", status: "failed" }],
        true,
      ),
    ).toBe(true);
    expect(isTerminalBuildReport(done7, false)).toBe(true);
    expect(isTerminalBuildReport(done7, true)).toBe(false);
  });
});

// ---- Q2: the search budget starts after query-gen -----------------------
// Same module-boundary mocks as research-loop-fixes.test.ts.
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
  delayMs: 0,
  calls: 0,
};
vi.mock("@/lib/agent-ai.server", () => ({
  tavilySearch: async () => {
    tavilyMock.calls += 1;
    if (tavilyMock.delayMs > 0) {
      await new Promise((r) => setTimeout(r, tavilyMock.delayMs));
    }
    return { answer: tavilyMock.answer, results: tavilyMock.results };
  },
}));

import { runResearchQueries } from "../research.server";

describe("runResearchQueries (Q2: budget starts after query-gen)", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    googleMock.response = null;
    googleMock.error = new Error("grounding failed");
    tavilyMock.answer = null;
    tavilyMock.delayMs = 0;
    tavilyMock.calls = 0;
    tavilyMock.results = [
      { title: "Ola S1 Pro price", url: "https://example.com/ola", snippet: "Rs 1.4 lakh" },
      { title: "Ather 450X", url: "https://example.com/ather", snippet: "Rs 1.5 lakh" },
    ];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("runs every query and returns one finding per query with sources", async () => {
    const out = await runResearchQueries(
      ["top scooters India 2026 prices", "Ather 450X price range", "TVS iQube specs"],
      6,
    );
    expect(out).toHaveLength(3);
    expect(out[0]?.provider).toBe("tavily");
    expect(out[0]?.results).toHaveLength(2);
    expect(tavilyMock.calls).toBe(3);
  });

  it("stops at the deadline instead of running queries that cannot finish", async () => {
    // Each search takes ~30ms but the budget is 10ms: only the first
    // query can start; the rest are skipped, and the run gets what the
    // first query found instead of nothing. (The old call site set the
    // deadline before query-gen, so a slow query-gen left zero time and
    // the loop broke before the FIRST search.)
    tavilyMock.delayMs = 30;
    const out = await runResearchQueries(["q1", "q2", "q3", "q4", "q5", "q6"], 6, 10);
    expect(out).toHaveLength(1);
    expect(tavilyMock.calls).toBe(1);
  });

  it("returns no findings when every search comes back empty", async () => {
    tavilyMock.results = [];
    const out = await runResearchQueries(["q1", "q2"], 6);
    expect(out).toHaveLength(0);
    expect(tavilyMock.calls).toBe(2);
  });
});

// ---- Q5: the carried diag=true form must reach the run ------------------
// hasDiagFlag itself was fixed in 578d5de4; the send site in BuildChat
// used an exact "1" check instead, so this pins the form the workspace
// URL actually carries after the dashboard navigates with diag=true.
describe("hasDiagFlag (Q5: the form the workspace URL carries)", () => {
  it("accepts diag=true, the form TanStack Router writes for the boolean", () => {
    expect(hasDiagFlag("?fresh=true&diag=true")).toBe(true);
    expect(hasDiagFlag("?diag=true")).toBe(true);
    expect(hasDiagFlag("?diag=1")).toBe(true);
  });
});
