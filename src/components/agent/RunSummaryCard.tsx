// The end-of-run report and the live preview the agent started by itself.
//
// This is the frame the user reads last, so it is built entirely from recorded
// facts: real diffs, real exit codes, the real verification verdict, and a preview
// URL that was only reported after the server actually answered. Where something
// could not be proven, the card says so plainly instead of implying success.
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileCode2,
  Globe,
  ListChecks,
  Server,
  Terminal as TerminalIcon,
  X,
} from "lucide-react";
import {
  formatBytes,
  formatRunDuration,
  previewFromParts,
  summaryFromParts,
  summaryVerdict,
  type AnyPart,
  type RunSummary,
} from "@/lib/agent-run-summary";

function Metric({
  icon: Icon,
  label,
  value,
  tone = "neutral",
}: {
  icon: typeof FileCode2;
  label: string;
  value: string;
  tone?: "neutral" | "good" | "bad";
}) {
  const colour =
    tone === "good" ? "text-success" : tone === "bad" ? "text-destructive" : "text-foreground";
  return (
    <div className="rounded-lg border border-border/70 bg-background/50 px-2.5 py-2">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      <p className={`mt-1 font-mono text-[13px] font-semibold tabular-nums ${colour}`}>{value}</p>
    </div>
  );
}

const TASK_ICON: Record<string, typeof Check> = {
  done: Check,
  completed: Check,
  failed: X,
  error: X,
  skipped: AlertTriangle,
};

function TaskList({ tasks }: { tasks: RunSummary["tasks"] }) {
  if (!tasks.length) return null;
  return (
    <div>
      <h4 className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        <ListChecks className="h-3 w-3" /> Tasks
      </h4>
      <ul className="space-y-1">
        {tasks.map((task, index) => {
          const Icon = TASK_ICON[task.status] ?? AlertTriangle;
          const tone =
            task.status === "done" || task.status === "completed"
              ? "text-success"
              : task.status === "failed" || task.status === "error"
                ? "text-destructive"
                : "text-muted-foreground";
          return (
            <li key={`${task.title}-${index}`} className="flex items-start gap-2 text-[12px]">
              <Icon className={`mt-0.5 h-3 w-3 shrink-0 ${tone}`} />
              <span className="min-w-0 flex-1 text-foreground">{task.title}</span>
              <span className={`shrink-0 font-mono text-[10px] uppercase ${tone}`}>
                {task.status}
              </span>
              {task.note && <span className="sr-only">{task.note}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FileChanges({ files }: { files: RunSummary["filesChanged"] }) {
  const [open, setOpen] = useState(files.length <= 8);
  if (!files.length) return null;
  const shown = open ? files : files.slice(0, 8);
  return (
    <div>
      <h4 className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        <FileCode2 className="h-3 w-3" /> Files written
      </h4>
      <ul className="space-y-0.5">
        {shown.map((file) => (
          <li
            key={file.path}
            className="flex items-center gap-2 rounded-md px-1.5 py-1 font-mono text-[11px] hover:bg-secondary/40"
          >
            <span
              className={`w-14 shrink-0 text-[9px] uppercase tracking-wide ${
                file.status === "added"
                  ? "text-success"
                  : file.status === "removed"
                    ? "text-destructive"
                    : "text-primary"
              }`}
            >
              {file.status}
            </span>
            <span className="min-w-0 flex-1 truncate text-foreground" title={file.path}>
              {file.path}
            </span>
            <span className="shrink-0 tabular-nums text-success">+{file.added}</span>
            <span className="shrink-0 tabular-nums text-destructive">−{file.removed}</span>
          </li>
        ))}
      </ul>
      {files.length > 8 && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
        >
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          {open ? "Show fewer" : `Show all ${files.length} files`}
        </button>
      )}
    </div>
  );
}

function FailedCommands({ commands }: { commands: RunSummary["failedCommands"] }) {
  if (!commands.length) return null;
  return (
    <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-2">
      <h4 className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-destructive">
        <AlertTriangle className="h-3 w-3" /> Commands that failed
      </h4>
      <ul className="space-y-1.5">
        {commands.map((entry, index) => (
          <li key={`${entry.command}-${index}`} className="font-mono text-[11px]">
            <p className="break-all text-foreground">
              <span className="text-primary">$</span> {entry.command}
              <span className="ml-1.5 rounded border border-destructive/30 px-1 text-[9px] text-destructive">
                exit {entry.exitCode}
              </span>
            </p>
            {entry.stderr && (
              <pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap break-words text-[10.5px] leading-[1.5] text-destructive/85">
                {entry.stderr}
              </pre>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The live preview, shown as soon as the agent's own server answers. */
export function PreviewCard({ parts }: { parts: AnyPart[] }) {
  const preview = useMemo(() => previewFromParts(parts), [parts]);
  if (!preview) return null;

  if (preview.ready && preview.url) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        className="overflow-hidden rounded-xl border border-success/30 bg-success/5"
      >
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          <Globe className="h-3.5 w-3.5 shrink-0 text-success" />
          <span className="text-[12px] font-medium text-foreground">Live preview running</span>
          <span className="rounded border border-success/30 bg-background/60 px-1.5 py-0.5 font-mono text-[10px] text-success">
            {preview.kind === "dev-script" ? "node dev server" : "node static server"}
            {typeof preview.httpStatus === "number" ? ` · HTTP ${preview.httpStatus}` : ""}
          </span>
          <a
            href={preview.url}
            target="_blank"
            rel="noreferrer noopener"
            className="ml-auto inline-flex items-center gap-1 rounded-md border border-success/40 bg-background px-2 py-1 text-[11px] font-semibold text-success transition hover:bg-success/10"
          >
            Open <ExternalLink className="h-3 w-3" />
          </a>
        </div>
        <p className="border-t border-success/20 px-3 py-1.5 font-mono text-[10px] break-all text-muted-foreground">
          {preview.url}
        </p>
      </motion.div>
    );
  }

  // Honest failure: the agent started a server but could not prove it answers.
  return (
    <div className="rounded-xl border border-border/70 bg-muted/30 px-3 py-2">
      <p className="flex items-center gap-2 text-[12px] text-muted-foreground">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" />
        Live preview could not be proven — the static preview is still showing your files.
      </p>
      {(preview.error || preview.reason) && (
        <p className="mt-1 font-mono text-[10.5px] leading-relaxed text-muted-foreground/80">
          {preview.error ?? preview.reason}
        </p>
      )}
    </div>
  );
}

/** The full end-of-run report. */
export function RunSummaryCard({ parts }: { parts: AnyPart[] }) {
  const summary = useMemo(() => summaryFromParts(parts), [parts]);
  const verdict = useMemo(() => (summary ? summaryVerdict(summary) : null), [summary]);
  const [open, setOpen] = useState(true);

  if (!summary || !verdict) return null;

  const netAdded = summary.filesChanged.reduce((sum, f) => sum + f.added, 0);
  const netRemoved = summary.filesChanged.reduce((sum, f) => sum + f.removed, 0);
  const totalBytes = summary.projectFiles.reduce((sum, f) => sum + f.bytes, 0);

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      aria-label="Run summary"
      className={`overflow-hidden rounded-2xl border ${
        verdict.ok ? "border-success/30 bg-card" : "border-warning/40 bg-card"
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 border-b border-border/60 px-3.5 py-2.5 text-left transition-colors hover:bg-secondary/40"
      >
        <span
          className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border ${
            verdict.ok
              ? "border-success/40 bg-success/10 text-success"
              : "border-warning/40 bg-warning/10 text-warning"
          }`}
        >
          {verdict.ok ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-[13px] font-semibold text-foreground">
            {verdict.label}
          </span>
          <span className="block truncate text-[11px] text-muted-foreground">
            {formatRunDuration(summary.durationMs)}
            {summary.intentLabel ? ` · ${summary.intentLabel}` : ""}
            {summary.filesChanged.length
              ? ` · ${summary.filesChanged.length} file${summary.filesChanged.length === 1 ? "" : "s"}`
              : ""}
            {summary.commandsRun
              ? ` · ${summary.commandsRun} command${summary.commandsRun === 1 ? "" : "s"}`
              : ""}
          </span>
        </span>
        <span className="shrink-0 text-muted-foreground">
          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </span>
      </button>

      {open && (
        <div className="space-y-3 p-3.5">
          {!verdict.ok && (
            <ul className="rounded-lg border border-warning/30 bg-warning/5 px-2.5 py-2 text-[11.5px] text-warning">
              {verdict.reasons.map((reason) => (
                <li key={reason} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-warning" />
                  {reason}
                </li>
              ))}
            </ul>
          )}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Metric
              icon={FileCode2}
              label="Files"
              value={`${summary.filesChanged.length} changed`}
              tone={summary.filesChanged.length ? "good" : "neutral"}
            />
            <Metric icon={FileCode2} label="Lines" value={`+${netAdded} −${netRemoved}`} />
            <Metric
              icon={TerminalIcon}
              label="Commands"
              value={`${summary.commandsSucceeded}/${summary.commandsRun} ok`}
              tone={
                summary.commandsRun === 0 ? "neutral" : summary.commandsFailed > 0 ? "bad" : "good"
              }
            />
            <Metric
              icon={Check}
              label="Checks"
              value={summary.checksOk === null ? "not run" : summary.checksOk ? "passed" : "failed"}
              tone={summary.checksOk === null ? "neutral" : summary.checksOk ? "good" : "bad"}
            />
          </div>

          {summary.checksSummary && (
            <p className="rounded-lg border border-border/60 bg-background/40 px-2.5 py-1.5 font-mono text-[10.5px] leading-relaxed text-muted-foreground">
              {summary.checksSummary}
            </p>
          )}

          <TaskList tasks={summary.tasks} />
          <FileChanges files={summary.filesChanged} />
          <FailedCommands commands={summary.failedCommands} />

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/60 pt-2 font-mono text-[10px] text-muted-foreground">
            <span>
              project: {summary.projectFiles.length} file
              {summary.projectFiles.length === 1 ? "" : "s"} · {formatBytes(totalBytes)}
            </span>
            {summary.repairRoundsUsed > 0 && (
              <span>repair rounds used: {summary.repairRoundsUsed}</span>
            )}
            {summary.machine && (
              <span className="inline-flex items-center gap-1">
                <Server className="h-2.5 w-2.5" />
                {summary.machine.reused ? "warm" : "fresh"} machine ·{" "}
                {summary.machine.sandboxId.slice(0, 12)}
              </span>
            )}
          </div>
        </div>
      )}
    </motion.section>
  );
}
