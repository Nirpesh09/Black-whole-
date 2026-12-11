import { describe, expect, it } from "vitest";
import {
  isEvidenceCompleteRun,
  mergeSummaryChecksOk,
} from "../agent-build-completion";

// This evaluates the current helper boundary against synthetic server observations.
// It does not execute the route or claim a production incident.
type Round = {
  revision: string;
  checkedRevision?: string;
  checks: boolean | null;
  previewRevision?: string;
  writes: boolean;
  taskFailed?: boolean;
};

const files = [{ path: "index.html" }, { path: "schedule.html" }];
const verified: Round = {
  revision: "a",
  checkedRevision: "a",
  checks: true,
  previewRevision: "a",
  writes: true,
};

const fixtures: ReadonlyArray<{
  name: string;
  rounds: readonly Round[];
  expected: boolean;
  priorHelper: boolean;
}> = [
  {
    name: "fresh checks and preview",
    rounds: [verified],
    expected: true,
    priorHelper: true,
  },
  {
    name: "new write after previous verification",
    rounds: [verified, { revision: "b", checks: null, writes: true }],
    expected: false,
    priorHelper: true,
  },
  {
    name: "same revision and no further writes keep the evidence",
    rounds: [verified, { revision: "a", checks: null, writes: false }],
    expected: true,
    priorHelper: true,
  },
  {
    name: "verified build then fresh failure",
    rounds: [
      verified,
      { revision: "a", checkedRevision: "a", checks: false, writes: false },
    ],
    expected: false,
    priorHelper: false,
  },
  {
    name: "checks current but preview still on older revision",
    rounds: [{ ...verified, revision: "b", checkedRevision: "b" }],
    expected: false,
    priorHelper: true,
  },
  {
    name: "checks and preview rerun successfully after more writes",
    rounds: [
      verified,
      {
        ...verified,
        revision: "b",
        checkedRevision: "b",
        previewRevision: "b",
      },
    ],
    expected: true,
    priorHelper: true,
  },
  {
    name: "provider returned no changes",
    rounds: [{ ...verified, writes: false }],
    expected: false,
    priorHelper: false,
  },
  {
    name: "a failed task blocks otherwise passing evidence",
    rounds: [{ ...verified, taskFailed: true }],
    expected: false,
    priorHelper: false,
  },
];

function replay(rounds: readonly Round[]) {
  let checks: boolean | null = null;
  let checkedRevision: string | undefined;
  let previewRevision: string | undefined;
  let touchedFiles = false;
  for (const round of rounds) {
    checks = mergeSummaryChecksOk(checks, round.checks);
    if (typeof round.checks === "boolean")
      checkedRevision = round.checkedRevision;
    if (round.previewRevision !== undefined)
      previewRevision = round.previewRevision;
    touchedFiles ||= round.writes;
  }
  const final = rounds[rounds.length - 1];
  if (!final) return { priorHelper: false, candidate: false };
  const priorHelper = isEvidenceCompleteRun({
    checksOk: checks,
    projectFiles: files,
    filesChanged: touchedFiles ? files : [],
    tasks: final.taskFailed ? [{ status: "failed" }] : [],
  });
  return {
    priorHelper,
    candidate:
      priorHelper &&
      checkedRevision === final.revision &&
      previewRevision === final.revision,
  };
}

describe("offline Harness² evaluation of completion evidence", () => {
  for (const fixture of fixtures) {
    it(fixture.name, () => {
      const result = replay(fixture.rounds);
      expect(result.priorHelper).toBe(fixture.priorHelper);
      expect(result.candidate).toBe(fixture.expected);
    });
  }
});
