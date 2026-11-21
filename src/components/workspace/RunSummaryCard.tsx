// ---------------------------------------------------------------------------
// RunSummaryCard — the honest end-of-run report for the Black Whole build chat.
//
// Every number here comes from the `data-summary` part the server assembled
// from things it actually observed: the classified intent, the final task
// list, real per-file diffs, the commands that ran with their true exit codes,
// the last verification verdict, and whether the live preview was genuinely
// proven to answer. Nothing is inferred by a model — that is how agents end
// up claiming work they did not do.
//
// Renders nothing when there is no summary yet.
// ---------------------------------------------------------------------------

import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileCode2,
  ListChecks,
  TerminalSquare,
} from "lucide-react";
import {
  formatRunDuration,
  summaryVerdict,
  type RunSummary,
} from "@/lib/agent-run-summary";

function Stat({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Clock3;
  label: string;
  value: string;
  tone?: "ok" | "bad";
}) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-zinc-950 px-2.5 py-2">
      <Icon
        className={`h-3.5 w-3.5 shrink-0 ${
          tone === "bad" ? "text-red-400" : tone === "ok" ? "text-emerald-400" : "text-zinc-500"
        }`}
      />
      <div className="min-w-0">
        <p className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">{label}</p>
        <p
          className={`truncate text-[12.5px] font-semibold tabular-nums ${
            tone === "bad" ? "text-red-300" : "text-zinc-100"
          }`}
        >
          {value}
        </p>
      </div>
    </div>
  );
}

export function RunSummaryCard({ summary }: { summary: RunSummary }) {
  const verdict = summaryVerdict(summary);
  const ok = verdict.ok;

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      aria-label={verdict.label}
      className="overflow-hidden rounded-xl border border-white/10 bg-black"
    >
      {summary.checkedRevision && <p className="px-3.5 pt-2 text-xs text-zinc-400">Checked revision <code title={summary.checkedRevision}>{summary.checkedRevision.slice(0, 12)}</code></p>}
      {/* verdict banner — strict on purpose */}
      <div
        className={`flex items-start gap-2.5 px-3.5 py-3 ${
          ok ? "bg-emerald-400/10" : "bg-amber-400/10"
        }`}
      >
        {ok ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
        ) : (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        )}
        <div className="min-w-0">
          <p
            className={`text-[13px] font-semibold ${
              ok ? "text-emerald-300" : "text-amber-300"
            }`}
          >
            {verdict.label}
            <span className="ml-2 font-normal tabular-nums text-[11.5px] opacity-70">
              {formatRunDuration(summary.durationMs)}
            </span>
            {summary.thoughtMs !== undefined && summary.thoughtMs >= 1000 && (
              <span
                className="ml-1.5 inline-flex items-center rounded-full border border-white/15 bg-white/5 px-1.5 py-px text-[10px] font-medium text-zinc-400"
                title="Time the agent spent reasoning before its first command"
              >
                Thought for {Math.max(1, Math.round(summary.thoughtMs / 1000))}s
              </span>
            )}
          </p>
          {!ok && verdict.reasons.length > 0 && (
            <ul className="mt-1 space-y-0.5">
              {verdict.reasons.map((r) => (
                <li key={r} className="text-[11.5px] leading-4 text-amber-200/80">
                  · {r}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="space-y-3 px-3.5 py-3">
        {/* stats */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat
            icon={FileCode2}
            label="Files changed"
            value={`${summary.filesChanged.length} (${summary.added}+ / ${summary.removed}−)`}
          />
          <Stat
            icon={TerminalSquare}
            label="Commands"
            value={`${summary.commandsSucceeded}/${summary.commandsRun} ok`}
            tone={summary.commandsFailed > 0 ? "bad" : summary.commandsRun > 0 ? "ok" : undefined}
          />
          <Stat
            icon={ListChecks}
            label="Checks"
            value={
              summary.checksOk === null
                ? "n/a"
                : summary.checksOk
                  ? "passed"
                  : "reported errors"
            }
            tone={summary.checksOk === false ? "bad" : summary.checksOk ? "ok" : undefined}
          />
          <Stat
            icon={Clock3}
            label="Repair rounds"
            value={String(summary.repairRoundsUsed)}
          />
        </div>

        {/* per-file changes */}
        {summary.filesChanged.length > 0 && (
          <div>
            <p className="mb-0.5 text-[12px] text-zinc-300">
              {(() => {
                const f = summary.filesChanged;
                const n = (x: string) => x.split("/").pop() ?? x;
                const head =
                  f.length === 1
                    ? `Updated ${n(f[0].path)}`
                    : f.length === 2
                      ? `Updated ${n(f[0].path)} and ${n(f[1].path)}`
                      : `Updated ${n(f[0].path)}, ${n(f[1].path)} and ${f.length - 2} more`;
                return head;
              })()}
            </p>
            <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-zinc-500">
              Changed files
            </p>
            <ul className="divide-y divide-white/5 rounded-lg border border-white/10 bg-zinc-950">
              {summary.filesChanged.slice(0, 30).map((f) => (
                <li key={f.path} className="flex items-center gap-2 px-2.5 py-1.5">
                  <span
                    className={`shrink-0 rounded px-1 py-px text-[9.5px] font-bold uppercase tracking-wide ${
                      f.status === "added"
                        ? "bg-emerald-400/15 text-emerald-300"
                        : f.status === "removed"
                          ? "bg-red-400/15 text-red-300"
                          : "bg-white/10 text-zinc-300"
                    }`}
                  >
                    {f.status === "added" ? "new" : f.status === "removed" ? "del" : "edit"}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-zinc-200">
                    {f.path}
                  </span>
                  <span className="shrink-0 text-[10px] font-semibold tabular-nums text-emerald-400">
                    +{f.added}
                  </span>
                  <span className="shrink-0 text-[10px] font-semibold tabular-nums text-red-400">
                    −{f.removed}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* failed commands with their real stderr */}
        {summary.failedCommands.length > 0 && (
          <div>
            <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-zinc-500">
              Failed commands
            </p>
            <div className="space-y-1.5">
              {summary.failedCommands.slice(0, 5).map((c, i) => (
                <div
                  key={`${c.command}-${i}`}
                  className="rounded-lg border border-red-400/20 bg-red-400/5 px-2.5 py-2"
                >
                  <div className="flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-zinc-100">
                      $ {c.command}
                    </code>
                    <span className="shrink-0 rounded bg-red-400/15 px-1 py-px text-[9.5px] font-semibold text-red-300">
                      exit {c.exitCode}
                    </span>
                  </div>
                  {c.stderr && (
                    <pre className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap break-words font-mono text-[10.5px] leading-[1.5] text-red-300/80">
                      {c.stderr}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* proven live preview */}
        {summary.preview?.ready && summary.preview.url && (
          <a
            href={summary.preview.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-500"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open the live preview
            {typeof summary.preview.httpStatus === "number" && (
              <span className="font-normal opacity-70">· HTTP {summary.preview.httpStatus}</span>
            )}
          </a>
        )}
        {summary.preview && !summary.preview.ready && (
          <p className="text-[11.5px] italic text-zinc-500">
            Live preview could not be proven
            {summary.preview.error ? ` — ${summary.preview.error}` : ""}. The files above are
            still written and safe.
          </p>
        )}
      </div>
    </motion.section>
  );
}
