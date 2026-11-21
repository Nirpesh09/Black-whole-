// Reads the real end-of-run record out of a streamed agent run.
//
// Every field comes from something the server actually observed while it worked:
// the classified intent, the final task list, real per-file diffs, the commands
// that ran with their true exit codes, the last verification verdict, and whether
// the live preview was genuinely proven to answer. A model is never asked to
// summarise its own run — that is how agents end up claiming work they did not do.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyPart = any;

export type SummaryTask = { title: string; status: string; note?: string | null };

export type SummaryFileChange = {
  path: string;
  status: string;
  added: number;
  removed: number;
};

export type FailedCommand = { command: string; exitCode: number; stderr?: string };

export type RunSummary = {
  intent?: string;
  intentLabel?: string;
  confidence?: number;
  durationMs: number;
  thoughtMs?: number;
  tasks: SummaryTask[];
  filesChanged: SummaryFileChange[];
  added: number;
  modified: number;
  removed: number;
  projectFiles: { path: string; bytes: number }[];
  commandsRun: number;
  commandsSucceeded: number;
  commandsFailed: number;
  failedCommands: FailedCommand[];
  checkedRevision?: string;
  checksOk: boolean | null;
  checksSummary: string | null;
  repairRoundsUsed: number;
  preview: {
    ready: boolean;
    url: string | null;
    kind?: string;
    httpStatus?: number | null;
    error?: string;
  } | null;
  machine: { sandboxId: string; reused: boolean } | null;
};

export type PreviewInfo = {
  ready: boolean;
  url: string | null;
  kind?: string;
  port?: number;
  httpStatus?: number | null;
  command?: string;
  detail?: string;
  reason?: string;
  error?: string;
};

/** The latest `data-summary` part, or null if the run has not produced one. */
export function summaryFromParts(parts: AnyPart[]): RunSummary | null {
  let found: RunSummary | null = null;
  for (const part of parts ?? []) {
    if (part?.type === "data-summary" && part?.data) {
      const d = part.data as Partial<RunSummary>;
      found = {
        intent: d.intent,
        intentLabel: d.intentLabel,
        confidence: d.confidence,
        durationMs: typeof d.durationMs === "number" ? d.durationMs : 0,
        tasks: Array.isArray(d.tasks) ? d.tasks : [],
        filesChanged: Array.isArray(d.filesChanged) ? d.filesChanged : [],
        thoughtMs: typeof d.thoughtMs === "number" ? d.thoughtMs : undefined,
        added: d.added ?? 0,
        modified: d.modified ?? 0,
        removed: d.removed ?? 0,
        projectFiles: Array.isArray(d.projectFiles) ? d.projectFiles : [],
        commandsRun: d.commandsRun ?? 0,
        commandsSucceeded: d.commandsSucceeded ?? 0,
        commandsFailed: d.commandsFailed ?? 0,
        failedCommands: Array.isArray(d.failedCommands) ? d.failedCommands : [],
        checkedRevision: typeof d.checkedRevision === "string" && /^[0-9a-f]{64}$/.test(d.checkedRevision) ? d.checkedRevision : undefined,
        checksOk: typeof d.checksOk === "boolean" ? d.checksOk : null,
        checksSummary: d.checksSummary ?? null,
        repairRoundsUsed: d.repairRoundsUsed ?? 0,
        preview: d.preview ?? null,
        machine: d.machine ?? null,
      };
    }
  }
  return found;
}

/** The latest `data-preview` part — the live Node preview the agent started itself. */
export function previewFromParts(parts: AnyPart[]): PreviewInfo | null {
  let found: PreviewInfo | null = null;
  for (const part of parts ?? []) {
    if (part?.type !== "data-preview" || !part?.data) continue;
    const d = part.data as PreviewInfo;
    found = {
      ready: !!d.ready,
      url: d.url ?? null,
      kind: d.kind,
      port: d.port,
      httpStatus: d.httpStatus ?? null,
      command: d.command,
      detail: d.detail,
      reason: d.reason,
      error: d.error,
    };
  }
  return found;
}

export function formatRunDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0s";
  const totalSeconds = ms / 1000;
  if (totalSeconds < 60) return `${totalSeconds.toFixed(1)}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.round(totalSeconds % 60);
  return seconds ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Whether the run genuinely finished clean. Deliberately strict: an unproven
 * preview or a failed command means the run is reported as having issues, because
 * a summary that flatters the agent is worse than no summary at all.
 */
export function summaryVerdict(summary: RunSummary): {
  ok: boolean;
  label: string;
  reasons: string[];
} {
  const reasons: string[] = [];
  if (summary.checksOk === false) reasons.push("verification reported errors");
  if (summary.commandsFailed > 0) {
    reasons.push(
      `${summary.commandsFailed} command${summary.commandsFailed === 1 ? "" : "s"} exited non-zero`,
    );
  }
  if (summary.filesChanged.length > 0 && summary.checksOk === null) {
    reasons.push("changed files have not been verified");
  }
  if (summary.preview && !summary.preview.ready) {
    reasons.push("preview readiness has not been confirmed");
  }
  const failedTasks = summary.tasks.filter((task) =>
    ["failed", "error", "blocked"].includes(task.status),
  );
  if (failedTasks.length) reasons.push(`${failedTasks.length} tasks failed or are blocked`);
  const unfinished = summary.tasks.filter((t) => t.status === "pending" || t.status === "running");
  if (unfinished.length) {
    reasons.push(`${unfinished.length} task${unfinished.length === 1 ? "" : "s"} never finished`);
  }
  if (summary.filesChanged.length === 0 && summary.commandsRun === 0) {
    reasons.push("no files were written and no commands ran");
  }
  return {
    ok: reasons.length === 0,
    label: reasons.length === 0 ? "Run complete" : "Completed with issues",
    reasons,
  };
}
