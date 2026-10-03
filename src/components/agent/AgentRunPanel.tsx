import { useEffect, useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  ListChecks,
  Brain,
  Check,
  ChevronDown,
  ClipboardList,
  FileCode2,
  GitCommitHorizontal,
  Hammer,
  Rocket,
  Search,
  ShieldCheck,
  SquareTerminal,
  Terminal,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StepReasoning } from "./StepReasoning";
import { ActivityTree } from "./ActivityTree";
import { summaryLine, type Activity, type ActivityStep } from "./activity";
import { AgentCore } from "./AgentCore";
import { PHASE_HUE, PHASE_LABEL, type AgentPhase } from "@/lib/agent-phase";

type Tab = "steps" | "tasks" | "files" | "commands" | "changes";

/* Six real stages of a build. Each step of the run is mapped by what the
   server actually streamed — no stage is lit up without evidence. */
type Stage = {
  id: string;
  label: string;
  icon: typeof Brain;
  test: (s: ActivityStep) => boolean;
};

const STAGES: Stage[] = [
  { id: "think", label: "Think", icon: Brain, test: (s) => s.phase === "understand" || /clarif|intent|brief/i.test(s.label) },
  { id: "research", label: "Research", icon: Search, test: (s) => s.phase === "research" || /(search|browser|fetch|read)/i.test(s.label) },
  { id: "plan", label: "Plan", icon: ClipboardList, test: (s) => s.phase === "plan" || /plan|task/i.test(s.label) },
  { id: "build", label: "Build", icon: Hammer, test: (s) => s.phase === "build" || /(write|edit|patch|create|file|html)/i.test(s.label) },
  { id: "verify", label: "Verify", icon: ShieldCheck, test: (s) => s.phase === "verify" || /(check|test|lint|command)/i.test(s.label) },
  { id: "ship", label: "Ship", icon: Rocket, test: (s) => /publish|deploy|sync/i.test(s.label) },
];

function stageOf(steps: ActivityStep[]) {
  const reached = new Set<string>();
  const runningNow = new Set<string>();
  for (const s of steps) {
    for (const stage of STAGES) {
      if (!stage.test(s)) continue;
      reached.add(stage.id);
      if (s.status === "running") runningNow.add(stage.id);
    }
  }
  // the active stage is the deepest one with a running step, else the deepest reached
  let active: string | null = null;
  for (const stage of [...STAGES].reverse()) {
    if (runningNow.has(stage.id)) { active = stage.id; break; }
  }
  if (!active) for (const stage of [...STAGES].reverse()) {
    if (reached.has(stage.id)) { active = stage.id; break; }
  }
  return { reached, active };
}

function Status({ status }: { status: ActivityStep["status"] }) {
  if (status === "running")
    return <span className="fx-dot-el inline-block h-2 w-2 shrink-0 rounded-full bg-primary" style={{ animation: "fx-dot 1.1s ease-in-out infinite" }} aria-label="In progress" />;
  if (status === "error") return <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-destructive" aria-label="Failed" />;
  return <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-label="Done" />;
}

/** A live timer that only ticks while the agent is running. */
function useLiveSeconds(activity: Activity) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!activity.running) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [activity.running]);
  return activity.running
    ? Math.max(0.1, (now - (activity.steps[0]?.ts ?? now)) / 1000)
    : activity.seconds;
}

/**
 * Mission Control — the live nervous system of the run.
 * Pipeline, terminal, files, diffs and tasks: every label, count and
 * status comes from the real streamed activity model.
 */
export function AgentRunPanel({ activity, onClose }: { activity: Activity; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("steps");
  const [openDiff, setOpenDiff] = useState<string | null>(null);
  const seconds = useLiveSeconds(activity);

  const commands = useMemo(
    () => activity.steps.filter((s) => s.kind === "tool" && /command/i.test(s.label)),
    [activity.steps],
  );
  const files = useMemo(
    () => [...new Map(activity.files.map((f) => [f.path, f])).values()],
    [activity.files],
  );

  const errored = activity.steps.some((s) => s.status === "error");
  const { reached, active } = useMemo(() => stageOf(activity.steps), [activity.steps]);
  const hue = errored
    ? "rgba(248, 113, 113, 0.9)"
    : activity.running
      ? PHASE_HUE[activity.phase?.phase ?? "understand"]
      : "rgba(74, 222, 128, 0.9)";

  const tabs: { key: Tab; label: string; icon: LucideIcon; count: number }[] = [
    { key: "steps", label: "Steps", icon: ListChecks, count: activity.steps.length },
    { key: "tasks", label: "Tasks", icon: ClipboardList, count: activity.tasks.length },
    { key: "files", label: "Files", icon: FileCode2, count: files.length },
    { key: "commands", label: "Commands", icon: Terminal, count: commands.length },
    { key: "changes", label: "Changes", icon: FileCode2, count: activity.diffs.length },
  ];
  const current = [...activity.steps].reverse().find((s) => s.status === "running");

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-transparent text-foreground">
      {/* aurora field behind the whole panel */}
      <div aria-hidden className="fx-aurora" />

      {/* header: core + live status + pipeline */}
      <header className="relative z-[1] shrink-0 border-b border-white/5 px-4 py-4 sm:px-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-4">
            <AgentCore
              state={errored ? "error" : activity.running ? "running" : "done"}
              hue={hue}
              size={64}
            />
            <div className="min-w-0">
              <p className="font-display text-base font-semibold tracking-tight">
                Mission Control
              </p>
              <p aria-live="polite" className="mt-0.5 break-words text-xs text-muted-foreground">
                {current
                  ? `${current.label}${current.detail ? ` · ${current.detail}` : ""}`
                  : summaryLine(activity)}
              </p>
              <p className="mt-1 text-[11px] tabular-nums" style={{ color: hue }}>
                {errored ? "Run finished with errors" : activity.running ? `Working · ${seconds.toFixed(1)}s` : `Done · ${seconds.toFixed(1)}s`}
              </p>
            </div>
          </div>
          <Button
            type="button" variant="ghost" size="icon-sm" onClick={onClose}
            aria-label="Back to preview" title="Back to preview"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* stage pipeline */}
        <div className="mt-4 flex items-center gap-1 overflow-x-auto pb-1" aria-label="Build stages">
          {STAGES.map((stage, i) => {
            const Icon = stage.icon;
            const isReached = reached.has(stage.id) || stage.id === active;
            const isActive = active === stage.id && activity.running;
            const stageHue = errored && isActive ? "rgba(248, 113, 113, 0.9)" : hue;
            return (
              <div key={stage.id} className="flex shrink-0 items-center">
                <div
                  className="flex flex-col items-center gap-1"
                  style={{ "--fx-hue": stageHue } as React.CSSProperties}
                  aria-current={isActive ? "step" : undefined}
                >
                  <span
                    className={`grid h-8 w-8 place-items-center rounded-full border transition-all ${
                      isActive
                        ? "fx-breathe border-transparent"
                        : isReached
                          ? "border-white/10 bg-white/5"
                          : "border-white/5 bg-transparent"
                    }`}
                    style={isActive ? { background: `${stageHue}1f`, borderColor: `${stageHue}66` } : undefined}
                  >
                    <Icon
                      className="h-3.5 w-3.5"
                      style={{ color: isActive || isReached ? stageHue : "var(--muted-foreground)" }}
                    />
                  </span>
                  <span
                    className="text-[9px] font-medium uppercase tracking-wider"
                    style={{ color: isActive ? stageHue : isReached ? "var(--foreground)" : "var(--muted-foreground)" }}
                  >
                    {stage.label}
                  </span>
                </div>
                {i < STAGES.length - 1 && (
                  <span
                    aria-hidden
                    className="mx-1 h-px w-4 sm:w-7"
                    style={{
                      background: isReached
                        ? `linear-gradient(90deg, ${stageHue}88, transparent)`
                        : "rgba(255,255,255,0.08)",
                      animation: activity.running && isReached ? "fx-beam 2.6s ease-in-out infinite" : undefined,
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </header>

      {/* tab pills */}
      <nav aria-label="Activity details" className="relative z-[1] flex shrink-0 gap-1.5 overflow-x-auto px-4 py-3 sm:px-5">
        {tabs.map(({ key, label, icon: TabIcon, count }) => (
          <button
            key={key}
            type="button"
            aria-current={tab === key ? "page" : undefined}
            onClick={() => setTab(key)}
            className="fx-pill flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <TabIcon className="h-3.5 w-3.5" />
            {label}
            <span className="tabular-nums opacity-60">{count}</span>
          </button>
        ))}
      </nav>

      {/* body */}
      <div className="workspace-scroll relative z-[1] min-h-0 flex-1 overflow-y-auto px-4 pb-6 sm:px-5">
        {tab === "steps" && (
          <div className="fx-panel fx-rise p-3">
            <ActivityTree steps={activity.steps} live={activity.running} />
          </div>
        )}

        {tab === "tasks" &&
          (activity.tasks.length ? (
            <ol className="fx-panel fx-rise space-y-3 p-4">
              {activity.tasks.map((task, i) => (
                <li key={`${i}-${task.title}`} className="flex items-start gap-3 text-sm">
                  <Status status={task.status === "failed" ? "error" : task.status === "done" || task.status === "skipped" ? "done" : "running"} />
                  <span className="min-w-0 flex-1 break-words">
                    {task.title}
                    {task.note && <span className="block text-xs text-muted-foreground">{task.note}</span>}
                  </span>
                  <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                    {task.status}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="fx-rise p-4 text-sm text-muted-foreground">No task list recorded yet.</p>
          ))}

        {tab === "files" &&
          (files.length ? (
            <ul className="fx-panel fx-rise divide-y divide-white/5 p-2">
              {files.map((file) => (
                <li key={file.path} className="flex min-w-0 items-center gap-3 px-2 py-2.5 text-sm">
                  <FileCode2 className="h-4 w-4 shrink-0" style={{ color: hue }} />
                  <span className="min-w-0 flex-1 break-all font-mono text-xs">{file.path}</span>
                  <span className="shrink-0 rounded-full bg-white/5 px-2 py-0.5 text-[10px] tabular-nums text-muted-foreground">
                    {(file.bytes / 1024).toFixed(1)} KB
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="fx-rise p-4 text-sm text-muted-foreground">No file changes recorded yet.</p>
          ))}

        {tab === "commands" && (
          <div className="fx-terminal fx-rise">
            <div className="flex items-center gap-2 border-b border-white/5 px-4 py-2.5">
              <SquareTerminal className="h-3.5 w-3.5" style={{ color: hue }} />
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Live terminal · {commands.length} command{commands.length === 1 ? "" : "s"}
              </span>
            </div>
            {commands.length ? (
              <ol className="max-h-full overflow-y-auto p-2 workspace-scroll">
                {commands.map((cmd) => (
                  <li key={cmd.key} className="rounded-lg px-2 py-2 transition-colors hover:bg-white/[0.03]">
                    <div className="flex items-start gap-2">
                      <Status status={cmd.status} />
                      <div className="min-w-0 flex-1">
                        <p className="break-all font-mono text-xs leading-5 text-foreground">
                          <span style={{ color: hue }}>$ </span>
                          {cmd.detail || cmd.label}
                        </p>
                        {cmd.error && <p className="break-all font-mono text-[11px] text-destructive">{cmd.error}</p>}
                        {cmd.ts && (
                          <time className="text-[10px] tabular-nums text-muted-foreground">
                            {new Date(cmd.ts).toLocaleTimeString()}
                          </time>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="px-4 py-6 text-center font-mono text-xs text-muted-foreground">
                waiting for first command…
              </p>
            )}
          </div>
        )}

        {tab === "changes" &&
          (activity.diffs.length ? (
            <div className="fx-rise space-y-2">
              {activity.diffs.map((diff) => {
                const total = Math.max(1, diff.added + diff.removed);
                return (
                  <div key={diff.path} className="fx-panel overflow-hidden">
                    <button
                      type="button"
                      aria-expanded={openDiff === diff.path}
                      onClick={() => setOpenDiff(openDiff === diff.path ? null : diff.path)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left"
                    >
                      <FileCode2 className="h-4 w-4 shrink-0" style={{ color: hue }} />
                      <span className="min-w-0 flex-1 break-all font-mono text-xs">{diff.path}</span>
                      <span className="shrink-0 font-mono text-[11px] text-success">+{diff.added}</span>
                      <span className="shrink-0 font-mono text-[11px] text-destructive">−{diff.removed}</span>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${openDiff === diff.path ? "rotate-180" : ""}`} />
                    </button>
                    <div aria-hidden className="flex h-[3px] w-full">
                      <span className="fx-diff-bar h-full bg-success/70" style={{ width: `${(diff.added / total) * 100}%` }} />
                      <span className="fx-diff-bar h-full bg-destructive/60" style={{ width: `${(diff.removed / total) * 100}%` }} />
                    </div>
                    {openDiff === diff.path && (
                      <StepReasoning
                        step={{ key: diff.path, label: diff.path, status: "done", kind: "tool", input: diff.patch, output: undefined }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="fx-rise p-4 text-sm text-muted-foreground">No changes recorded yet.</p>
          ))}

        {activity.checkpoint && (
          <p className="mt-5 flex items-center gap-2 border-t border-white/5 pt-3 text-xs text-muted-foreground">
            <GitCommitHorizontal className="h-4 w-4" style={{ color: hue }} />
            Checkpoint saved · {new Date(activity.checkpoint.at).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
}


