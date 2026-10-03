import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  FileCode2,
  GitCommitHorizontal,
  GitCompare,
  ListChecks,
  Globe,
  ListTree,
  Search,
  TerminalSquare,
} from "lucide-react";
import {
  asText,
  collectActivity,
  summaryLine,
  type ActivityDiff,
  type ActivityStep,
  type ActivityTask,
  type AnyPart,
} from "./activity";
import { ActivityTree } from "./ActivityTree";
import { BreathingGlow } from "./ActivityBox";
import { PHASE_HUE, PHASE_LABEL, type AgentPhase } from "@/lib/agent-phase";

/**
 * Shared live activity card for both agents (spec §21, §23, §25).
 * Every row comes from a real streamed event — tool parts or data-step parts.
 * Compact by default; details open progressively in tabs.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const FAST = 0.16;
const PANEL = 0.28;

type Tab = "timeline" | "tasks" | "changes" | "files" | "commands" | "research" | "errors";

function isCommand(s: ActivityStep) {
  return s.kind === "tool" && /command/i.test(s.label);
}
function isResearch(s: ActivityStep) {
  return s.kind === "tool" && /(search|browser|fetch|site status)/i.test(s.label);
}

/** Agent core: segmented halo while running, calm check when done, still warning on error. */
function CoreMark({ state, hue }: { state: "running" | "done" | "error"; hue: string }) {
  const reduce = useReducedMotion();
  if (state === "error")
    return (
      <span className="grid h-7 w-7 place-items-center rounded-full border border-destructive/40 bg-destructive/10">
        <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
      </span>
    );
  if (state === "done")
    return (
      <motion.span
        initial={reduce ? false : { scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.4, ease: EASE }}
        className="grid h-7 w-7 place-items-center rounded-full border border-success/40 bg-success/10"
      >
        <Check className="h-3.5 w-3.5 text-success" />
      </motion.span>
    );
  return (
    <span className="relative grid h-7 w-7 place-items-center" aria-label="Working">
      <span className="absolute inset-0">
        <BreathingGlow size={28} hue={hue} />
      </span>
      <motion.svg
        viewBox="0 0 28 28"
        className="absolute inset-0"
        style={{ color: hue }}
        animate={reduce ? undefined : { rotate: 360 }}
        transition={{ duration: 2.4, repeat: Infinity, ease: "linear" }}
      >
        <circle cx="14" cy="14" r="12" fill="none" stroke="currentColor" strokeOpacity=".18" strokeWidth="1.5" />
        <circle
          cx="14" cy="14" r="12" fill="none" stroke="currentColor" strokeWidth="1.5"
          strokeDasharray="10 6 4 55" strokeLinecap="round"
        />
      </motion.svg>
      <motion.span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: hue }}
        animate={reduce ? undefined : { opacity: [0.5, 1, 0.5], scale: [0.9, 1.1, 0.9] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
      />
    </span>
  );
}

function StepIcon({ status }: { status: ActivityStep["status"] }) {
  const reduce = useReducedMotion();
  if (status === "done") return <Check className="h-3.5 w-3.5 text-success" />;
  if (status === "error") return <AlertTriangle className="h-3.5 w-3.5 text-destructive" />;
  return (
    <motion.span
      className="h-2 w-2 rounded-full bg-primary"
      animate={reduce ? undefined : { opacity: [0.35, 1, 0.35] }}
      transition={{ duration: 1.2, repeat: Infinity }}
    />
  );
}

function useElapsed(active: boolean) {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return Math.max(0, Math.round((now - start) / 1000));
}

/** Phase pill derived from the real step that is currently running. */
function phaseOf(state: "running" | "done" | "error", label: string) {
  const busy = "border-primary/40 bg-primary/10 text-primary";
  if (state === "done") return { label: "Verified", cls: "border-success/40 bg-success/10 text-success" };
  if (state === "error") return { label: "Needs attention", cls: "border-destructive/40 bg-destructive/10 text-destructive" };
  const l = label.toLowerCase();
  if (/(check|command|verify|test)/.test(l)) return { label: "Running checks", cls: busy };
  if (/(patch|build|writ|edit|creat)/.test(l)) return { label: "Patching code", cls: busy };
  if (/(web|browser|fetch|site|research)/.test(l)) return { label: "Researching", cls: busy };
  if (/(plan|task|analy|score|enhanc|clarif)/.test(l)) return { label: "Planning", cls: busy };
  if (/(map|search|read|referen|list|file)/.test(l)) return { label: "Exploring code", cls: busy };
  return { label: "Thinking", cls: busy };
}

/* ------------------------------------------------------------------ */
/* Base44-style verbs: a live sentence ("Building index.html…") and a  */
/* past-tense badge ("Wrote index.html"), derived from the real step. */
/* ------------------------------------------------------------------ */

function shortName(p: string) {
  return p.split("/").pop() || p;
}

function looksLikePath(v: string) {
  return /\.[a-z0-9]{1,5}$/i.test(v) || v.includes("/");
}

function objectOf(s: ActivityStep) {
  if (s.path) return shortName(s.path);
  const detail = (s.detail ?? "").trim();
  if (detail && looksLikePath(detail)) return shortName(detail);
  if (detail) return detail.length > 42 ? detail.slice(0, 42) + "…" : detail;
  return s.label || "your site";
}

function verbPair(s: ActivityStep): { present: string; past: string; object: string } {
  const l = (s.label || "").toLowerCase();
  if (/building the site/.test(l)) return { present: "Building", past: "Built", object: "your site" };
  if (/editing files|apply_patch/.test(l)) return { present: "Editing", past: "Edited", object: objectOf(s) };
  if (/running command/.test(l)) return { present: "Running", past: "Ran", object: "checks" };
  if (/checking the code/.test(l)) return { present: "Checking", past: "Checked", object: "your code" };
  if (/writing the build plan|planning/.test(l)) return { present: "Planning", past: "Planned", object: objectOf(s) };
  if (/searching the web/.test(l)) return { present: "Researching", past: "Searched", object: objectOf(s) };
  if (/opening in browser|fetching|checking site/.test(l)) return { present: "Researching", past: "Opened", object: objectOf(s) };
  if (/reading|listing|mapping|searching the code|finding references/.test(l))
    return { present: "Reading", past: "Read", object: objectOf(s) };
  if (/scoring|enhancing|analysing/.test(l)) return { present: "Understanding", past: "Analysed", object: "your brief" };
  if (/diagnos/.test(l)) return { present: "Diagnosing", past: "Diagnosed", object: objectOf(s) };
  if (/restore|checkpoint/.test(l)) return { present: "Restoring", past: "Restored", object: "a checkpoint" };
  return { present: "Working", past: "Updated", object: objectOf(s) };
}

/** Base44's past-tense collapse: "Updated index.html, hero.css, and 2 more". */
function updatedSummary(activity: { files: { path: string }[] }) {
  const names = activity.files.map((f) => shortName(f.path));
  if (names.length === 0) return "Done";
  if (names.length === 1) return `Updated ${names[0]}`;
  if (names.length === 2) return `Updated ${names[0]} and ${names[1]}`;
  return `Updated ${names[0]}, ${names[1]}, and ${names.length - 2} more`;
}

/**
 * The rows Base44 shows in the collapsed card: research checks and writes,
 * not bookkeeping steps (scoring, phase changes, task-list updates).
 */
function workRows(steps: ActivityStep[]) {
  return steps.filter(
    (s) =>
      !/(scoring|enhancing|analysing the brief|changing phase|updating the task list|listing checkpoints|listing project files)/i.test(
        s.label || "",
      ),
  );
}

export function AgentActivityCard({
  parts,
  streaming,
  title,
}: {
  parts: AnyPart[];
  streaming: boolean;
  title?: string;
}) {
  const activity = useMemo(() => collectActivity(parts, streaming), [parts, streaming]);
  const reduce = useReducedMotion() ?? false;
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("timeline");
  const live = streaming && activity.steps.some((s) => s.status === "running");
  const elapsed = useElapsed(live);

  const steps = activity.steps;
  if (steps.length === 0) return null;

  const errors = steps.filter((s) => s.status === "error");
  const writes = workRows(steps);
  const commands = steps.filter(isCommand);
  const research = steps.filter(isResearch);
  const state: "running" | "done" | "error" = live ? "running" : errors.length ? "error" : "done";
  const doneCount = steps.filter((s) => s.status === "done").length;
  const pct = Math.round((doneCount / steps.length) * 100);

  // Compact view: last 6 real rows, running first-class.
  const tabs: { id: Tab; label: string; icon: typeof ListTree; count: number }[] = [
    { id: "timeline", label: "Timeline", icon: ListTree, count: steps.length },
    { id: "tasks", label: "Tasks", icon: ListChecks, count: activity.tasks.length },
    { id: "changes", label: "Changes", icon: GitCompare, count: activity.diffs.length },
    { id: "files", label: "Files", icon: FileCode2, count: activity.files.length },
    { id: "commands", label: "Commands", icon: TerminalSquare, count: commands.length },
    { id: "research", label: "Research", icon: Search, count: research.length },
    { id: "errors", label: "Errors", icon: AlertTriangle, count: errors.length },
  ].filter((t) => t.id === "timeline" || t.count > 0) as never;

  // Base44 pattern: the header is the live sentence while working
  // ("Building index.html…") and collapses to a past-tense summary when the
  // run finishes ("Updated index.html, hero.css, and 2 more").
  const liveStep = [...steps].reverse().find((s) => s.status === "running");
  const liveVerb = liveStep ? verbPair(liveStep) : null;
  const heading =
    title ??
    (state === "running"
      ? liveVerb
        ? `${liveVerb.present} ${liveVerb.object}…`
        : "Working…"
      : state === "error"
        ? "Finished with issues"
        : updatedSummary(activity));

  const current = [...steps].reverse().find((s) => s.status === "running") ?? steps[steps.length - 1];
  const phase = phaseOf(state, current?.label ?? "");
  const currentPhase: AgentPhase = activity.phase?.phase ?? current?.phase ?? "build";
  const hue = PHASE_HUE[currentPhase];
  const phaseNote = activity.phase?.note;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: PANEL, ease: EASE }}
      style={{
        "--agent-glow": hue,
        ...(state === "running" ? { borderColor: `${hue}66` } : {}),
      } as React.CSSProperties}
      className={`relative overflow-hidden rounded-2xl border bg-card/70 backdrop-blur transition-colors duration-200 ${
        state === "running" ? "agent-breathe" : state === "error" ? "border-destructive/40" : "border-border"
      }`}
    >
      {state === "running" && (
        <>
          <div aria-hidden className="agent-sheen pointer-events-none absolute inset-0" />
          {!reduce && (
            <motion.div
              aria-hidden
              className="pointer-events-none absolute -inset-px rounded-2xl"
              style={{ background: `radial-gradient(60% 80% at 10% 0%, ${hue}33, transparent 70%)`, filter: "blur(18px)" }}
              animate={{ opacity: [0.35, 0.8, 0.35] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
            />
          )}
        </>
      )}
      {/* Real progress line: done steps / seen steps. */}
      <div className="absolute inset-x-0 top-0 h-px bg-border">
        <motion.div
          className={state === "error" ? "h-full bg-destructive" : "h-full bg-primary"}
          animate={{ width: `${state === "done" ? 100 : pct}%` }}
          transition={{ duration: 0.4, ease: EASE }}
        />
      </div>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="relative flex w-full items-center gap-3 px-3.5 pt-3 pb-2 text-left"
      >
        <CoreMark state={state} hue={hue} />
        <div className="min-w-0 flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={heading}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: FAST, ease: EASE }}
              className="truncate font-display text-sm font-semibold text-foreground"
            >
              {heading}
              {state === "running" && (
                <span className="agent-ellipsis" aria-hidden>…</span>
              )}
            </motion.p>
          </AnimatePresence>
          <p className="truncate text-[11px] tabular-nums text-muted-foreground">
            {live
              ? `${doneCount}/${steps.length} steps`
              : errors.length
                ? `${errors.length} issue${errors.length === 1 ? "" : "s"} found`
                : summaryLine(activity)}
          </p>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {!open && (
        <ol className="space-y-1 px-3.5 pb-3 pt-1">
          {writes.slice(-8).map((row) => {
            const v = verbPair(row);
            const running = row.status === "running";
            return (
              <motion.li
                key={row.key}
                layout
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: FAST, ease: EASE }}
                className="flex min-w-0 items-center gap-2 text-[12px]"
              >
                <span className="grid h-3.5 w-3.5 shrink-0 place-items-center">
                  <StepIcon status={row.status} />
                </span>
                <span
                  className={`shrink-0 ${running ? "font-medium text-foreground" : "text-muted-foreground"}`}
                >
                  {running ? v.present : v.past}
                </span>
                <span className="min-w-0 truncate rounded-md border border-border bg-secondary/60 px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
                  {v.object}
                </span>
              </motion.li>
            );
          })}
          {writes.length > 8 && (
            <li className="pl-[22px] text-[11px] text-muted-foreground">
              and {writes.length - 8} earlier action{writes.length - 8 === 1 ? "" : "s"}
            </li>
          )}
        </ol>
      )}

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="details"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: PANEL, ease: EASE }}
            className="overflow-hidden border-t border-border"
          >
            <div className="flex gap-1 overflow-x-auto px-2.5 pt-2" role="tablist">
              {tabs.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => setTab(t.id)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] transition-colors duration-150 ${
                      tab === t.id ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    {t.label}
                    <span className="tabular-nums opacity-70">{t.count}</span>
                  </button>
                );
              })}
            </div>

            <div className="max-h-80 overflow-y-auto px-3.5 py-3 text-xs">
              {tab === "timeline" && <ActivityTree steps={steps} live={live} />}
              {tab === "errors" && <StepList steps={errors} />}
              {tab === "tasks" && <TaskList tasks={activity.tasks} />}
              {tab === "changes" && <DiffList diffs={activity.diffs} />}
              {tab === "research" && <StepList steps={research} withOutput />}
              {tab === "commands" && (
                <div className="space-y-2">
                  {commands.map((c) => {
                    const out = (c.output ?? {}) as { stdout?: string; stderr?: string; exitCode?: number };
                    return (
                      <div key={c.key} className="overflow-hidden rounded-lg border border-border bg-background/60">
                        <div className="flex items-center gap-2 border-b border-border px-2.5 py-1.5 font-mono text-[11px]">
                          <StepIcon status={c.status} />
                          <span className="truncate text-foreground">$ {c.detail ?? (c.input as { command?: string })?.command}</span>
                          {typeof out.exitCode === "number" && (
                            <span className={`ml-auto ${out.exitCode === 0 ? "text-success" : "text-destructive"}`}>
                              exit {out.exitCode}
                            </span>
                          )}
                        </div>
                        {(out.stdout || out.stderr || c.error) && (
                          <pre className="max-h-40 overflow-auto whitespace-pre-wrap px-2.5 py-2 font-mono text-[11px] text-muted-foreground">
                            {asText(out.stdout)}
                            {out.stderr ? `\n${asText(out.stderr)}` : ""}
                            {c.error ? `\n${c.error}` : ""}
                          </pre>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {tab === "files" && (
                <ul className="space-y-1">
                  {activity.files.map((f) => (
                    <li key={f.path} className="flex items-center gap-2 font-mono text-[11px]">
                      <FileCode2 className="h-3.5 w-3.5 text-primary" />
                      <span className="truncate text-foreground">{f.path}</span>
                      <span className="ml-auto tabular-nums text-muted-foreground">
                        {(f.bytes / 1024).toFixed(1)} KB
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!live && activity.checkpoint && (
        <div className="flex items-center gap-2 border-t border-border px-3.5 py-2 text-[11px] text-muted-foreground">
          <GitCommitHorizontal className="h-3.5 w-3.5 text-primary" />
          Checkpoint · {new Date(activity.checkpoint.at).toLocaleTimeString()} ·{" "}
          {activity.checkpoint.files.length} file{activity.checkpoint.files.length === 1 ? "" : "s"}
        </div>
      )}
    </motion.div>
  );
}

function StepList({ steps, withOutput }: { steps: ActivityStep[]; withOutput?: boolean }) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  if (!steps.length) return <p className="text-muted-foreground">Nothing here yet.</p>;
  return (
    <ol className="relative space-y-2 border-l border-border pl-4">
      {steps.map((s) => {
        const expandable = s.input !== undefined || s.output !== undefined || !!s.error;
        const isOpen = openKey === s.key;
        return (
          <li key={s.key} className="relative">
            <span className="absolute -left-[21px] top-0.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-card">
              <StepIcon status={s.status} />
            </span>
            <button
              type="button"
              disabled={!expandable}
              onClick={() => setOpenKey(isOpen ? null : s.key)}
              className="w-full text-left disabled:cursor-default"
            >
              <span className="flex items-center gap-1.5 text-foreground">
                {/search|browser|fetch/i.test(s.label) && <Globe className="h-3 w-3 text-muted-foreground" />}
                {s.label}
                {s.ts ? (
                  <span className="ml-auto tabular-nums text-muted-foreground/70">
                    {new Date(s.ts).toLocaleTimeString()}
                  </span>
                ) : null}
              </span>
              {s.detail && <span className="block truncate text-muted-foreground">{s.detail}</span>}
              {s.error && <span className="block text-destructive">{s.error}</span>}
            </button>
            {isOpen && expandable && (
              <pre className="mt-1.5 max-h-48 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-background/60 p-2 font-mono text-[10.5px] text-muted-foreground">
                {s.input !== undefined ? `input\n${asText(s.input, 800)}\n\n` : ""}
                {s.output !== undefined ? `output\n${asText(s.output)}` : ""}
              </pre>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function TaskList({ tasks }: { tasks: ActivityTask[] }) {
  return (
    <ol className="space-y-1.5">
      {tasks.map((t, i) => (
        <li key={`${t.title}-${i}`} className="flex items-start gap-2">
          <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center">
            <StepIcon
              status={t.status === "done" || t.status === "skipped" ? "done" : t.status === "failed" ? "error" : "running"}
            />
          </span>
          <span className={t.status === "skipped" ? "text-muted-foreground line-through" : "text-foreground"}>
            {t.title}
            {t.note ? <span className="block text-[11px] text-muted-foreground">{t.note}</span> : null}
          </span>
          <span className="ml-auto shrink-0 text-[10px] uppercase tracking-wide text-muted-foreground">{t.status}</span>
        </li>
      ))}
    </ol>
  );
}

function DiffList({ diffs }: { diffs: ActivityDiff[] }) {
  const [openPath, setOpenPath] = useState<string | null>(diffs.length === 1 ? diffs[0]!.path : null);
  return (
    <div className="space-y-2">
      {diffs.map((d) => {
        const isOpen = openPath === d.path;
        const lines = d.patch.split("\n").slice(4);
        return (
          <div key={d.path} className="overflow-hidden rounded-lg border border-border bg-background/60">
            <button
              type="button"
              onClick={() => setOpenPath(isOpen ? null : d.path)}
              aria-expanded={isOpen}
              className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left font-mono text-[11px] hover:bg-secondary"
            >
              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="truncate text-foreground">{d.path}</span>
              <span className="rounded bg-secondary px-1 text-[10px] uppercase text-muted-foreground">{d.status}</span>
              <span className="ml-auto tabular-nums text-success">+{d.added}</span>
              <span className="tabular-nums text-destructive">−{d.removed}</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} />
            </button>
            {isOpen && (
              <pre className="max-h-72 overflow-auto border-t border-border py-1 font-mono text-[11px] leading-5">
                {lines.map((line, i) => (
                  <div
                    key={i}
                    className={`px-2.5 ${
                      line.startsWith("+")
                        ? "bg-success/10 text-success"
                        : line.startsWith("-")
                          ? "bg-destructive/10 text-destructive"
                          : line.startsWith("@@")
                            ? "text-primary"
                            : "text-muted-foreground"
                    }`}
                  >
                    {line || " "}
                  </div>
                ))}
              </pre>
            )}
          </div>
        );
      })}
    </div>
  );
}
