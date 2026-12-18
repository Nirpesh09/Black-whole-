// ---------------------------------------------------------------------------
// ConsolePanel — Mission Control. The complete, professional activity console
// for one run, Base44-grade: phase-grouped steps, expandable real payloads,
// the dark terminal transcript, per-file diffs, live progress — all on solid
// light surfaces with crisp ink text.
// ---------------------------------------------------------------------------

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, buildTree, asText, activityStepTotals, hasUnresolvedErrors, unresolvedErrorSteps } from "@/components/agent/activity";
import { terminalFromParts, formatDuration } from "@/lib/agent-terminal";
import { Check, ChevronDown, ChevronRight, Clock, FileCode2, Globe, Search, Terminal as TerminalIcon, X, Zap } from "lucide-react";
import { LiveDot, ProgressRail, StepChip, LiveDuration, Ellipsis } from "./bits";
import { ConnectorSuggestionCard } from "./ConnectorSuggestionCard";
import { CARD, INK, PHASE_ACCENT, PHASE_TINT, TERMINAL } from "./tokens";
import { PHASE_LABEL, type AgentPhase } from "@/lib/agent-phase";

function StepRow({
  step,
  children,
  index = 0,
}: {
  step: Activity["steps"][number];
  children?: React.ReactNode;
  index?: number;
}) {
  const [open, setOpen] = useState(false);
  const detail = asText(step.input, 600) || asText(step.output, 600);
  const accent = step.phase ? PHASE_ACCENT[step.phase] : PHASE_ACCENT.build;
  const running = step.status === "running";
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.6, delay: Math.min(index * 0.03, 0.24) }}
    >
      <button
        type="button"
        disabled={!step.input && !step.output}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start gap-2.5 rounded-lg px-2 py-[7px] text-left transition-colors enabled:hover:bg-slate-50"
      >
        {(step.input || step.output) ? (
          open ? <ChevronDown className="mt-1 h-3 w-3 shrink-0 text-slate-400" /> : <ChevronRight className="mt-1 h-3 w-3 shrink-0 text-slate-400" />
        ) : (
          <span className="mt-1 h-3 w-3 shrink-0" />
        )}
        <StepChip status={step.status} accent={accent} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className={`text-[12.5px] leading-5 ${step.status === "running" ? "font-semibold text-slate-900" : "font-medium text-slate-800"}`}>
              {step.label}
            </span>
            {step.status === "running" && <Ellipsis color={accent} />}
            {(running || step.ts) && (
              <LiveDuration startedAt={running ? step.ts ?? undefined : undefined} running={running} />
            )}
          </div>
          {(step.detail || step.path) && (
            <p className={`truncate text-[11px] leading-4 ${step.status === "running" ? "text-slate-500" : "text-slate-400"}`}>
              {step.path ?? step.detail}
            </p>
          )}
        </div>
        {step.status === "running" && <LiveDot color={accent} className="mt-1.5" />}
      </button>
      <AnimatePresence initial={false}>
        {open && !!(step.input || step.output) && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden pl-8 pr-2"
          >
            <pre className="mb-1.5 max-h-56 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] leading-5 text-slate-600">
              {detail || "—"}
            </pre>
          </motion.div>
        )}
      </AnimatePresence>
      {children}
    </motion.div>
  );
}

function PhaseSection({ phase, label, steps, running }: { phase: AgentPhase; label: string; steps: Activity["steps"]; running: boolean }) {
  const accent = PHASE_ACCENT[phase];
  const hasRunning = steps.some((s) => s.status === "running");
  const hasError = unresolvedErrorSteps(steps).length > 0;
  const [open, setOpen] = useState(true);
  return (
    <section className="space-y-0.5">
      <div className="sticky top-0 z-[1] -mx-1 flex items-center gap-2 bg-white/92 px-1 py-2 backdrop-blur-sm">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          {open ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
          <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide ${PHASE_TINT[phase]}`} style={{ color: accent }}>
            {label}
          </span>
          <span className="text-[10.5px] tabular-nums text-slate-400">{steps.length}</span>
        </button>
        {(hasRunning || running) && <LiveDot color={accent} size={6} />}
        {hasError && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="space-y-0.5">
              {steps.map((step, i) => (
                <StepRow key={step.key} step={step} index={i} />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export function ConsolePanel({
  workspace = false,
  activity,
  parts,
  onClose,
}: {
  workspace?: boolean;
  activity: Activity;
  parts?: AnyParts;
  onClose?: () => void;
}) {
  const groups = useMemo(() => buildTree(activity.steps), [activity.steps]);
  const { commands } = useMemo(() => terminalFromParts(parts ?? []), [parts]);
  const [termOpen, setTermOpen] = useState(true);

  // Background runs stream stages as timeline text, not tool parts, so
  // activity.steps is empty for the whole run. Count those stages too, or
  // Mission Control shows "0/0 steps — No steps yet" for a 126-stage run
  // (2026-12-05 Max live test).
  const totals = activityStepTotals(activity);
  const totalSteps = totals.total;
  // A background line can mark a start, retry or failure. Only ticks confirm completion.
  const doneCount = workspace
    ? totals.done - activity.timelineEntries.filter((line) => !/^✓/.test(line)).length
    : totals.done;
  const pct = totalSteps ? Math.round((doneCount / totalSteps) * 100) : 0;
  // A verification error the agent fixed and re-verified clean is a
  // resolved issue, not an open one (2026-12-06 Max live test: one stale
  // verify-audit error step kept a clean run at "Finished with issues",
  // 35/36). Only errors no later re-run has cleared count here.
  const anyError = hasUnresolvedErrors(activity.steps);
  const accent = workspace ? "var(--primary)" : activity.phase ? PHASE_ACCENT[activity.phase.phase] : PHASE_ACCENT.build;

  const orderedPhases: AgentPhase[] = ["understand", "plan", "research", "build", "command", "verify", "debug"];

  return (
    <div className="flex h-full flex-col bg-white">
      {/* header */}
      <header className="shrink-0 border-b border-slate-200 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          {activity.running ? <LiveDot color={accent} /> : <Check className="h-3.5 w-3.5 text-emerald-600" />}
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-slate-900">Mission Control</p>
            <p className={`text-[11px] ${activity.running ? "text-indigo-600" : INK.meta}`}>
              {activity.running
                ? activity.phase?.note ?? (workspace ? "Working" : PHASE_LABEL[activity.phase?.phase ?? "build"])
                : anyError
                  ? "Finished with issues"
                  : workspace ? "Activity log" : `Completed${activity.seconds ? ` in ${activity.seconds}s` : ""}`}
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="mt-3">
          <ProgressRail value={activity.running ? undefined : pct} indeterminate={activity.running} />
          <div className="mt-1.5 flex items-center gap-3 text-[10.5px] tabular-nums text-slate-400">
            <span className="flex items-center gap-1"><Zap className="h-3 w-3" /> {doneCount}/{totalSteps} steps</span>
            {activity.files.length > 0 && <span className="flex items-center gap-1"><FileCode2 className="h-3 w-3" /> {activity.files.length} files</span>}
            {activity.searches > 0 && <span className="flex items-center gap-1"><Search className="h-3 w-3" /> {activity.searches}</span>}
            {activity.screenshots.length > 0 && <span className="flex items-center gap-1"><Globe className="h-3 w-3" /> {activity.screenshots.length}</span>}
            {activity.seconds > 0 && <span className="ml-auto flex items-center gap-1"><Clock className="h-3 w-3" /> {activity.seconds}s</span>}
          </div>
        </div>
      </header>

      {/* body */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
        {/* Connector suggestion — appears only when this run needs a
            service the user has not connected yet. */}
        {!workspace && <ConnectorSuggestionCard parts={parts ?? []} />}
        {groups.length === 0 && activity.timelineEntries.length === 0 && (
          <p className="px-2 py-8 text-center text-[12px] text-slate-400">{workspace && !activity.running ? "No steps recorded." : "No steps yet — the agent is just starting."}</p>
        )}
        {/* Background-run stages: the run's real timeline lines, shown when
            no tool steps exist yet (otherwise the panel would read "No steps
            yet" for the whole run). */}
        {groups.length === 0 && activity.timelineEntries.length > 0 && (
          <section className="space-y-0.5">
            <p className="px-1 py-1 text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">Background progress</p>
            <div className="space-y-0.5">
              {activity.timelineEntries.map((line, i) => (
                <p key={i} className="truncate px-2 py-[7px] text-[12.5px] leading-5 text-slate-800">
                  {line}
                </p>
              ))}
            </div>
          </section>
        )}
        {[...groups]
          .sort((a, b) => orderedPhases.indexOf(a.phase as AgentPhase) - orderedPhases.indexOf(b.phase as AgentPhase))
          .map((group) => (
            <PhaseSection
              key={group.phase}
              phase={group.phase as AgentPhase}
              label={group.label}
              steps={group.nodes.map((n) => n.step)}
              running={group.status === "running"}
            />
          ))}

        {/* real terminal transcript */}
        {commands.length > 0 && (
          <section className="space-y-1.5">
            <button
              type="button"
              onClick={() => setTermOpen((v) => !v)}
              className="flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-left"
            >
              {termOpen ? <ChevronDown className="h-3.5 w-3.5 text-slate-400" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
              <TerminalIcon className="h-3.5 w-3.5 text-slate-500" />
              <span className="text-[12.5px] font-semibold text-slate-800">Terminal</span>
              <span className="text-[10.5px] tabular-nums text-slate-400">{commands.length} command{commands.length === 1 ? "" : "s"}</span>
            </button>
            <AnimatePresence initial={false}>
              {termOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="overflow-hidden"
                >
                  <div className={`${TERMINAL} max-h-72 space-y-3 overflow-y-auto p-3`}>
                    {commands.map((cmd) => (
                      <div key={cmd.id}>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-medium text-emerald-400">$</span>
                          <code className="min-w-0 flex-1 whitespace-pre-wrap break-all font-mono text-[11px] text-slate-200">{cmd.command}</code>
                          {cmd.running ? (
                            <span className="text-[10px] font-medium text-indigo-300">running…</span>
                          ) : cmd.exitCode === 0 ? (
                            <span className="rounded bg-emerald-500/15 px-1 py-px text-[9.5px] font-semibold text-emerald-300">exit 0</span>
                          ) : (
                            <span className="rounded bg-red-500/15 px-1 py-px text-[9.5px] font-semibold text-red-300">exit {cmd.exitCode}</span>
                          )}
                          {cmd.durationMs ? <span className="text-[9.5px] tabular-nums text-slate-500">{formatDuration(cmd.durationMs)}</span> : null}
                        </div>
                        {(cmd.stdout || cmd.stderr) && (
                          <div className="mt-1 max-h-32 overflow-auto border-l border-slate-800 pl-2 font-mono text-[10.5px] leading-[1.5] text-slate-400">
                            {(cmd.stdout || "").split("\n").map((line, i) => (
                              <div key={`o-${i}`} className="agent-term-line whitespace-pre-wrap break-words">
                                {line || " "}
                              </div>
                            ))}
                            {cmd.stderr &&
                              cmd.stderr.split("\n").map((line, i) => (
                                <div key={`e-${i}`} className="agent-term-line whitespace-pre-wrap break-words text-red-300">
                                  {line || " "}
                                </div>
                              ))}
                            {cmd.running && <span className="agent-term-caret text-slate-300" aria-hidden />}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}

        {/* per-file diff summary, real numbers from build_website / apply_patch */}
        {activity.diffs.length > 0 && (
          <section className="space-y-1.5">
            <p className="px-1 py-1 text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">File changes</p>
            <div className={`${CARD} divide-y divide-slate-100`}>
              {activity.diffs.slice(0, 40).map((d) => (
                <div key={d.path} className="flex items-center gap-2.5 px-3 py-2">
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-slate-700">{d.path}</span>
                  <span className="shrink-0 text-[10px] font-semibold tabular-nums text-emerald-600">+{d.added}</span>
                  <span className="shrink-0 text-[10px] font-semibold tabular-nums text-red-500">−{d.removed}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyParts = any[];
