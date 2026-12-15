import { Space } from "@/components/observatory/Space";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  Circle,
  Copy,
  Brain,
  Files,
  FilePenLine,
  Waypoints,
  BookOpen,
  ListChecks,
  ShieldCheck,
  Layers,
  Globe,
  Sparkles,
  CircleAlert,
  FileSearch,
  RotateCcw,
  ArrowUpRight,
  ScrollText,
  Image as ImageIcon,
  Search,
  Square,
  SquareTerminal,
  X,
} from "lucide-react";
import type { Activity, AnyPart } from "@/components/agent/activity";
import { asText } from "@/components/agent/activity";
import { BuildRunIntro } from "./BuildRun";
import { PHASE_LABEL } from "@/lib/agent-phase";
import { summaryFromParts, type RunSummary } from "@/lib/agent-run-summary";

/** Progress comes from public activity and tool events, never raw model reasoning. */
type Row = {
  id: string;
  kind: "tool" | "step" | "research";
  tool?: string;
  label: string;
  preview: string;
  status: "running" | "done" | "error" | "cancelled" | "recorded";
  detail: string;
  exitCode?: number;
  paths?: string[];
};

// The same visual vocabulary for live background lines and saved tool calls.
// Classify the operation, never arbitrary arguments, code, or a provider trace.
function motionKind(row: Row) {
  const name = String(row.tool || row.label || "")
    .toLowerCase()
    .replace(/_/g, " ");
  if (/^writing (?:files|\d+ files)\b/.test(name)) return "files";
  if (/^(writing|editing) /.test(name)) return "write";
  if (/^reading project files/.test(name)) return "read";
  if (/^retry|^continuing|^↻/.test(name) || row.detail.startsWith("↻")) return "retry";
  if (/skill|remember|recall memory|teach|saving your preference|saved context/.test(name))
    return "skill";
  if (/debug|diagnos|trac(e|ing)|references|search code|codebase/.test(name)) return "trace";
  if (/verif|check|test|audit|security scan/.test(name)) return "verify";
  if (/research|browse|search|fetch|web page|crawl/.test(name)) return "search";
  if (/plan|task list|brief|clarification/.test(name)) return "plan";
  if (/image|screenshot/.test(name)) return "image";
  if (/build website|building the site|site built/.test(name)) return "build";
  if (/writ|editing|edit |edits|patch|rename/.test(name))
    return (row.paths?.length ?? 0) > 1 || /writing files|files written/.test(name)
      ? "files"
      : "write";
  if (/read|list files|project map/.test(name)) return "read";
  if (/command|shell|bash|terminal/.test(name)) return "command";
  if (/publish|deploy/.test(name)) return "deploy";
  if (/thinking|understand|agent started/.test(name)) return "think";
  return "work";
}

const marks = {
  think: Brain,
  plan: ListChecks,
  search: Globe,
  read: FileSearch,
  write: FilePenLine,
  files: Files,
  trace: Waypoints,
  skill: BookOpen,
  verify: ShieldCheck,
  command: SquareTerminal,
  build: Layers,
  image: ImageIcon,
  deploy: ArrowUpRight,
  work: Sparkles,
  retry: RotateCcw,
  report: ScrollText,
  issue: CircleAlert,
};

function filePaths(input: { path?: unknown; files?: unknown } | undefined) {
  const paths = new Set<string>();
  if (typeof input?.path === "string" && input.path) paths.add(input.path);
  if (Array.isArray(input?.files))
    for (const f of input.files) {
      const path = typeof f === "string" ? f : f?.path;
      if (typeof path === "string" && path) paths.add(path);
    }
  return [...paths];
}

function pretty(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  try {
    return JSON.stringify(v, null, 2);
  } catch {
    return String(v);
  }
}

export function rowsFromParts(parts: AnyPart[], live: boolean, activity: Activity): Row[] {
  const rows: Row[] = [];
  const index = new Map<string, number>();
  const put = (r: Row) => {
    const at = index.get(r.id);
    if (at === undefined) {
      index.set(r.id, rows.length);
      rows.push(r);
    } else rows[at] = r;
  };
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const type: string = p?.type ?? "";
    // The forced research pass (High/Max) streams its findings as a
    // structured data-research part: its own row with the real source
    // URLs (or the honest no-sources note), never merged into the
    // thinking row and never invented.
    if (type === "data-research" && p.data && typeof p.data === "object") {
      const d = p.data as {
        sourcesFound?: boolean;
        note?: string | null;
        findings?: Array<{
          query?: string;
          provider?: string;
          results?: Array<{ title?: string; url?: string }>;
        }>;
      };
      const findings = Array.isArray(d.findings) ? d.findings : [];
      const sources = findings.flatMap((f) => (Array.isArray(f.results) ? f.results : []));
      const withUrl = sources.filter((r) => typeof r?.url === "string" && r.url);
      const detail = d.sourcesFound
        ? findings
            .map((f) =>
              [
                f.query ? `${f.query} (via ${f.provider ?? "web"})` : "",
                ...(f.results ?? []).map((r) => `- ${r.title ?? r.url} — ${r.url}`),
              ]
                .filter(Boolean)
                .join("\n"),
            )
            .join("\n\n")
        : (d.note ?? "Live web research returned no usable sources for this request.");
      put({
        id: `research-${i}`,
        kind: "research",
        tool: "web_search",
        label: d.sourcesFound
          ? `Research — ${withUrl.length} source${withUrl.length === 1 ? "" : "s"}`
          : "Research — no live sources",
        preview: withUrl[0]?.title ?? withUrl[0]?.url ?? (d.note ?? "").slice(0, 90),
        status: "done",
        detail,
      });
      continue;
    }
    // The run-level error part (data-run-error) carries the failure's
    // failDetail — the raw provider error — but rowsFromParts used to
    // have NO case for it, so the only visible trace of a failed final
    // message was the plain text part ("Agent chat failed, try again
    // later.") with no raw line when expanded. The drain timeline DID
    // render raw for data-run-error (mapStreamEvent), so the first-run
    // failures showed "— raw: {…Scaleway 423…}" — but the LATER failures
    // (write-file failures inside the second message and the final
    // message, 2026-12-06 Max live test) showed no raw at all, because
    // their failDetail rode on a part the chat never rendered. Tool
    // rows still show only errorText (no raw is ever attached to
    // tool-output-error events) — the run-level row next to them now
    // carries the cause instead.
    if (type === "data-run-error" && p.data && typeof p.data === "object") {
      const d = p.data as { message?: unknown; failDetail?: unknown };
      const msg = typeof d.message === "string" && d.message ? d.message : "The run hit an error";
      const raw = typeof d.failDetail === "string" ? d.failDetail : "";
      put({
        id: `run-error-${i}`,
        kind: "step",
        label: msg,
        preview: raw ? raw.slice(0, 90) : "",
        status: "error",
        detail: raw ? `${msg}\n\n— raw: ${raw}` : msg,
      });
      continue;
    }
    if (type === "data-skill" && p.data?.id && typeof p.data.name === "string") {
      put({
        id: `skill-${p.data.id}`,
        kind: "step",
        tool: "skill",
        label: `Skill loaded — ${p.data.name}`,
        preview: typeof p.data.teaches === "string" ? p.data.teaches : "",
        detail: [p.data.name, p.data.teaches].filter(Boolean).join("\n"),
        status: "done",
      });
      continue;
    }
    if (
      type === "data-phase" &&
      typeof p.data?.phase === "string" &&
      Object.hasOwn(PHASE_LABEL, p.data.phase)
    ) {
      const label = PHASE_LABEL[p.data.phase as keyof typeof PHASE_LABEL];
      put({
        id: `phase-${p.id ?? i}`,
        kind: "step",
        label,
        preview: "",
        detail: "",
        status: "recorded",
      });
      continue;
    }
    if (type === "data-step" && p.data?.id) {
      const d = p.data;
      put({
        id: `step-${d.id}`,
        kind: "tool",
        tool: d.group,
        paths: filePaths(d),
        label: d.label,
        preview: d.detail || d.path || "",
        status:
          d.status === "error"
            ? "error"
            : d.status === "done"
              ? "done"
              : live
                ? "running"
                : "cancelled",
        detail: [d.detail, d.path, d.error].filter(Boolean).join("\n"),
      });
      continue;
    }
    if (type.startsWith("tool-") || type === "dynamic-tool") {
      const tool = type === "dynamic-tool" ? String(p.toolName ?? "tool") : type.slice(5);
      if (tool === "set_phase" || tool === "update_tasks") continue;
      const state: string = p.state ?? "";
      const out = p.output;
      const exit =
        typeof out?.exitCode === "number"
          ? out.exitCode
          : typeof out?.exit_code === "number"
            ? out.exit_code
            : undefined;
      const denied = state === "output-denied";
      const failed =
        state === "output-error" ||
        denied ||
        out?.ok === false ||
        Boolean(out?.error) ||
        (exit !== undefined && exit !== 0);
      const done = state === "output-available";
      const status: Row["status"] = failed
        ? "error"
        : done
          ? "done"
          : !live
            ? "cancelled"
            : "running";
      const input = p.input ?? p.args;
      const paths = filePaths(input);
      const cmd =
        typeof input?.command === "string"
          ? input.command
          : typeof input?.query === "string"
            ? input.query
            : typeof input?.path === "string"
              ? input.path
              : "";
      const nice = tool.replace(/_/g, " ");
      const isShell = /^(?:bash|shell|run_command|run_terminal)$/.test(tool);
      put({
        id: `tool-${p.toolCallId ?? i}`,
        kind: "tool",
        tool,
        paths,
        label:
          status === "running"
            ? `${isShell ? "Running" : "Using"} ${nice}...`
            : status === "error"
              ? denied
                ? `${nice} denied`
                : `${nice} failed`
              : status === "cancelled"
                ? `${nice} cancelled`
                : isShell
                  ? "Command finished"
                  : nice.charAt(0).toUpperCase() + nice.slice(1),
        preview:
          paths.length > 1 ? paths.join(" · ") : cmd ? (cmd.split("\n")[0] ?? "").slice(0, 80) : "",
        status,
        exitCode: exit,
        detail: [
          paths.length > 1 ? paths.join("\n") : cmd && (isShell ? `$ ${cmd}` : cmd),
          p.errorText,
          out !== undefined && asText(pretty(out), 4000),
        ]
          .filter(Boolean)
          .join("\n\n"),
      });
    }
  }
  // Background polling carries recorded lines and tasks, not tool parts.
  // Prefer detailed operation parts when present so they never render twice.
  if (!rows.some((r) => r.kind === "tool")) {
    const hasTaskUpdate = parts.some((p) => p?.type === "tool-update_tasks");
    const steps = activity.steps.filter((step) => step.kind !== "tool" || !hasTaskUpdate);
    for (const step of steps) {
      put({
        id: step.key,
        kind: step.kind === "tool" ? "tool" : "step",
        tool: step.group,
        label: step.label,
        preview: step.detail ?? step.path ?? "",
        status: step.status === "running" && !live ? "cancelled" : step.status,
        detail: [step.detail, step.path, step.error, pretty(step.input), pretty(step.output)]
          .filter(Boolean)
          .join("\n"),
      });
    }
    if (!steps.length) {
      const entries = parts.flatMap((p) =>
        p?.type === "data-timeline" && Array.isArray(p.entries)
          ? p.entries.filter(
              (entry: unknown): entry is string => typeof entry === "string" && !!entry.trim(),
            )
          : [],
      ) as string[];
      entries.forEach((entry, i) => {
        const done = /^✓/.test(entry);
        const failed = /^[✗✕❌⚠]/.test(entry);
        const cancelled = /^■/.test(entry) || / skipped — /.test(entry);
        put({
          id: `timeline-${i}`,
          kind: "step",
          label: entry.replace(/^[→✓✗✕❌⚠■▶↻⏸]\s*/, ""),
          preview: "",
          status: failed
            ? "error"
            : cancelled
              ? "cancelled"
              : done
                ? "done"
                : live && i === entries.length - 1 && /^[→▶↻]/.test(entry)
                  ? "running"
                  : "recorded",
          detail: entry,
        });
      });
    }
  }
  const tasks = activity.tasks.length ? activity.tasks : (summaryFromParts(parts)?.tasks ?? []);
  tasks.forEach((task, i) => {
    put({
      id: `task-${i}`,
      kind: "step",
      label: task.title,
      preview: task.note ?? "",
      status:
        task.status === "failed"
          ? "error"
          : task.status === "done"
            ? "done"
            : task.status === "skipped"
              ? "cancelled"
              : task.status === "running"
                ? live
                  ? "running"
                  : "cancelled"
                : "recorded",
      detail: [task.title, task.status, task.note].filter(Boolean).join("\n"),
    });
  });
  return rows;
}

/** Time only operations observed entering and leaving an active state in this tab. */
function useObservedTimes(rows: Row[]) {
  const times = useRef(new Map<string, { start: number; end?: number }>());
  useEffect(() => {
    const now = performance.now();
    for (const row of rows) {
      const previous = times.current.get(row.id);
      if (row.status === "running" && !previous) {
        times.current.set(row.id, { start: now });
      } else if (row.status !== "running" && previous && previous.end === undefined) {
        // A recovered or already completed row otherwise has no local duration.
        previous.end = now;
      }
    }
  }, [rows]);
  return times.current;
}

function TimelineRow({ row, duration }: { row: Row; duration?: number }) {
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();
  const kind = motionKind(row);
  const Icon = marks[kind];
  const canExpand = Boolean(row.detail);
  const label = (
    <>
      {canExpand ? (
        <ChevronRight
          aria-hidden="true"
          className="size-3 shrink-0 transition-transform motion-reduce:transition-none group-aria-expanded:rotate-90"
        />
      ) : (
        <span className="size-3 shrink-0" />
      )}
      <span className="nr-node" aria-hidden="true">
        <Icon size={15} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={row.status === "running" ? "block font-medium text-foreground" : "block"}>
          {row.label}
        </span>
        {row.preview && (
          <span className="block truncate font-mono text-[11px] text-muted-foreground">
            {row.preview}
          </span>
        )}
      </span>
    </>
  );

  return (
    <li className="nr-event min-w-0" data-kind={kind} data-state={row.status}>
      <div className="flex min-w-0 items-center gap-2 text-[12px] text-muted-foreground">
        {canExpand ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={detailId}
            onClick={() => setExpanded((v) => !v)}
            className="group flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1.5 text-left hover:bg-muted/60 focus-visible:outline focus-visible:outline-ring"
          >
            {label}
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-2 px-1.5 py-1.5">{label}</div>
        )}
        <span className="flex shrink-0 items-center gap-1.5 pr-1 tabular-nums">
          {typeof duration === "number" && duration >= 0.05 && <span>{duration.toFixed(1)}s</span>}
          {row.exitCode !== undefined && row.status !== "running" && (
            <span className={row.exitCode ? "text-destructive" : undefined}>
              exit {row.exitCode}
            </span>
          )}
          {row.status === "done" && <Check className="nr-check size-3.5" aria-label="Completed" />}
          {row.status === "error" && (
            <X className="size-3.5 text-destructive" aria-label="Failed" />
          )}
          {row.status === "cancelled" && (
            <span>{row.detail.includes("skipped") ? "Skipped" : "Stopped"}</span>
          )}
          {row.status === "running" && (
            <>
              <Circle className="nr-dot size-2 fill-current" aria-hidden="true" />
              <span className="sr-only">In progress</span>
            </>
          )}
        </span>
      </div>
      {canExpand && (
        <div
          id={detailId}
          inert={!expanded}
          className={`grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none ${expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="relative mb-1 ml-5 rounded-md border border-border bg-muted/35 p-2">
              {row.kind === "tool" && (
                <button
                  type="button"
                  className="absolute right-2 top-2 rounded p-1 text-muted-foreground hover:bg-muted focus-visible:outline focus-visible:outline-ring"
                  aria-label="Copy details"
                  onClick={() => void navigator.clipboard?.writeText(row.detail).catch(() => {})}
                >
                  <Copy className="size-3.5" aria-hidden="true" />
                </button>
              )}
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] pr-6 font-mono text-[11px] leading-relaxed text-muted-foreground">
                {row.detail}
              </pre>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

function durationLabel(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function count(n: number, noun: string) {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

function Signal({ kind }: { kind: keyof typeof marks }) {
  const Icon = marks[kind];
  return (
    <span className="nr-signal" aria-hidden="true">
      <svg viewBox="0 0 44 44" className="nr-rings" fill="none" stroke="currentColor">
        <circle cx="22" cy="22" r="19" opacity=".25" />
        <circle
          cx="22"
          cy="22"
          r="19"
          strokeDasharray="24 16 2 77.38"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="41" cy="22" r="2.5" fill="currentColor" stroke="none" />
      </svg>
      <Icon key={kind} size={18} strokeWidth={1.8} />
    </span>
  );
}

function Clock({ start, heartbeat }: { start?: number; heartbeat?: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);
  const quiet = heartbeat && now - heartbeat >= 15000;
  return (
    <span className="nr-clock">
      {start ? durationLabel(Math.max(0, now - start)) : "Live"}
      {quiet ? ` · Server updated ${durationLabel(now - heartbeat)} ago` : ""}
    </span>
  );
}

export function StartingRun({ startedAt }: { startedAt?: number }) {
  return (
    <div className="nr-run nr-start" data-live="true" data-kind="think" role="status">
      <Space core />
      Starting agent <Clock start={startedAt} />
    </div>
  );
}

function currentTitle(row: Row | undefined, kind: keyof typeof marks, active: Row[]) {
  if (!row) return "Thinking";
  const paths = new Set(
    active.filter((r) => ["files", "write"].includes(motionKind(r))).flatMap((r) => r.paths ?? []),
  );
  if ((kind === "write" || kind === "files") && paths.size > 1)
    return `Writing ${paths.size} files`;
  if (row.tool === "write_file" && row.paths?.length) return `Writing ${row.paths[0]}`;
  if (row.tool === "read_file" && row.paths?.length) return `Reading ${row.paths[0]}`;
  if (row.tool === "run_command") return "Running a command";
  if (row.tool === "apply_patch") return "Applying edits";
  if (row.tool === "build_website") return "Building the site";
  if (row.tool === "diagnose") return "Tracing the issue";
  if (row.tool === "run_checks") return "Running checks";
  if (row.tool === "verify_preview") return "Checking the preview";
  if (row.tool === "use_skills") return "Loading skills";
  if (row.tool === "remember") return "Saving your preference";
  if (row.tool === "recall_memory") return "Reading saved context";
  if (row.tool === "propose_plan") return "Planning the work";
  if (row.tool === "find_references") return "Tracing references";
  return row.label
    .replace(
      /^Running (\w+(?:_\w+)+)…$/,
      (_, name: string) => "Running " + name.replaceAll("_", " "),
    )
    .replace(/(…|\.\.\.)$/, "");
}

/** A checkpoint changes only when a recorded result arrives. */
function checkpoint(rows: Row[]) {
  const completed = rows.filter((r) => r.status === "done");
  const latest = rows.filter((r) => r.status === "error" || r.status === "done").at(-1);
  if (!latest) return null;
  const writes = new Set(
    completed
      .filter((r) => motionKind(r) === "write" || motionKind(r) === "files")
      .flatMap((r) => r.paths ?? []),
  );
  const Icon =
    latest.status === "error" ? CircleAlert : motionKind(latest) === "skill" ? BookOpen : Check;
  const text =
    latest.status === "error"
      ? latest.label
      : writes.size && ["files", "write"].includes(motionKind(latest))
        ? `${count(writes.size, "file")} written`
        : latest.label + (latest.paths?.length === 1 ? ` · ${latest.paths[0]}` : "");
  return (
    <p key={latest.id + text} className="nr-milestone" role="status" data-state={latest.status}>
      <Icon size={14} />
      <span>
        {completed.length > 1 && latest.status === "done" ? `${completed.length} completed · ` : ""}
        {text}
      </span>
    </p>
  );
}

function Report({
  summary,
  rows,
  activity,
}: {
  summary: RunSummary | null;
  rows: Row[];
  activity: Activity;
}) {
  const files = summary?.filesChanged ?? activity.diffs;
  const written = new Set(
    rows
      .filter((r) => r.status === "done" && ["write", "files"].includes(motionKind(r)))
      .flatMap((r) => r.paths ?? []),
  );
  const done = rows.filter((r) => r.status === "done").length;
  const errors = rows.filter((r) => r.status === "error").length;
  const stopped = rows.filter((r) => r.status === "cancelled").length;
  const commands =
    summary?.commandsRun ??
    rows.filter((r) => motionKind(r) === "command" && r.exitCode !== undefined).length;
  const facts = [
    files.length
      ? count(files.length, "file") + " changed"
      : !summary && written.size
        ? count(written.size, "file") + " written"
        : "",
    commands
      ? count(commands, "command") +
        (summary?.commandsFailed ? ` (${summary.commandsFailed} failed)` : "")
      : "",
    done ? count(done, "event") + " completed" : "",
    errors ? count(errors, "error") + " recorded" : "",
    stopped ? `${stopped} stopped or skipped` : "",
    summary?.repairRoundsUsed ? count(summary.repairRoundsUsed, "repair round") : "",
    activity.skills.length ? count(activity.skills.length, "skill") + " loaded" : "",
  ].filter(Boolean);
  return (
    <div className="nr-report">
      {facts.length > 0 && <p>{facts.join(" · ")}</p>}
      {summary && (
        <p data-warning={summary.checksOk === false || summary.preview?.ready === false}>
          {summary.checksOk === false
            ? "Checks failed"
            : summary.checksOk === true
              ? "Checks passed"
              : "No check result"}
          {summary.preview
            ? summary.preview.ready
              ? " · Preview ready"
              : " · Preview unavailable"
            : ""}
        </p>
      )}
      {(files.length > 0 || summary?.checksSummary || !!summary?.failedCommands.length) && (
        <details>
          <summary>Review results</summary>
          {files.map((f, i) => (
            <div key={i} className="nr-file">
              <span>{f.path}</span>
              <small>
                {f.status}
                {Number.isFinite(f.added) && Number.isFinite(f.removed)
                  ? ` · +${f.added} −${f.removed}`
                  : ""}
              </small>
            </div>
          ))}
          {summary?.checksSummary && <p>{summary.checksSummary}</p>}
          {summary?.failedCommands.map((f, i) => (
            <p key={i} data-warning="true">
              {f.command} · exit {f.exitCode}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}

export function NormalRunTimeline({
  parts,
  activity,
  live,
  startedAt,
  onStop,
}: {
  parts: AnyPart[];
  activity: Activity;
  live: boolean;
  startedAt?: number;
  onStop?: () => void;
}) {
  const rows = useMemo(() => rowsFromParts(parts, live, activity), [parts, live, activity]);
  const summary = useMemo(() => summaryFromParts(parts), [parts]);
  const opening = parts.find((p) => p?.type === "data-public-opening")?.data?.text;
  const heartbeat = parts.find((p) => p?.type === "data-heartbeat")?.data?.updatedAt;
  const times = useObservedTimes(rows);
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const [all, setAll] = useState(false);
  const bodyId = useId();
  const open = expanded ?? live;
  const tasks = rows.filter((r) => r.id.startsWith("task-"));
  const finished = tasks.filter((t) => t.status === "done").length;
  const blocked = tasks.filter((t) => t.status === "error").length;
  const skipped = tasks.filter((t) => t.status === "cancelled").length;
  const events = rows.filter((r) => !r.id.startsWith("task-"));
  const active = events.filter((r) => r.status === "running");
  const current = active.at(-1) ?? tasks.find((t) => t.status === "running");
  const last = events.at(-1);
  const phase = last?.id.startsWith("phase-") ? last : undefined;
  const issues =
    summary?.checksOk === false ||
    !!summary?.commandsFailed ||
    summary?.preview?.ready === false ||
    blocked > 0 ||
    last?.status === "error";
  const thinking = parts.some((p) => p?.type === "reasoning" && p.state === "streaming");
  const headline = live
    ? !current && !phase && !thinking && events.length
      ? "Working"
      : currentTitle(current ?? phase, current ? motionKind(current) : "think", active)
    : "Run summary";
  const kind = live
    ? /^Writing \d+ files$/.test(headline)
      ? "files"
      : current
        ? motionKind(current)
        : phase
          ? motionKind(phase)
          : "think"
    : issues
      ? "issue"
      : "report";
  const timeline =
    live && !all
      ? events.filter((r, i) => i >= events.length - 4 || r.status === "running")
      : events;
  const renderRow = (row: Row) => {
    const time = times.get(row.id);
    const end = time?.end ?? (time && row.status !== "running" ? performance.now() : undefined);
    return (
      <TimelineRow
        key={row.id}
        row={row}
        duration={time && end !== undefined ? (end - time.start) / 1000 : undefined}
      />
    );
  };
  const title = (
    <>
      {live ? <Space core kind={kind} /> : <Signal kind={kind} />}
      <span className="nr-title">
        {live && <small className="nr-agent">Normal Agent</small>}
        <strong key={headline}>{headline}</strong>
        <span>
          {events.length > 0 && count(events.length, "event")}
          {events.length > 0 && (live || !!summary?.durationMs) ? " · " : ""}
          {live ? (
            <Clock start={startedAt} heartbeat={heartbeat} />
          ) : summary?.durationMs ? (
            durationLabel(summary.durationMs)
          ) : null}
        </span>
      </span>
      {events.length > 0 && <ChevronRight size={15} className="nr-chevron" aria-hidden="true" />}
    </>
  );
  return (
    <div className="min-w-0 space-y-2">
      {typeof opening === "string" ? (
        <p className="bw-opening">{opening}</p>
      ) : (
        <BuildRunIntro parts={parts} />
      )}
      {(rows.length > 0 || live || summary) && (
        <section className="nr-run" data-live={live} data-kind={kind} aria-label="Agent execution">
          <span className="sr-only" role="status" aria-atomic="true">
            {headline}
          </span>
          <div className="nr-head">
            {events.length > 0 ? (
              <button
                className="nr-toggle"
                type="button"
                aria-expanded={open}
                aria-controls={bodyId}
                onClick={() => setExpanded(!open)}
              >
                {title}
              </button>
            ) : (
              <div className="nr-toggle">{title}</div>
            )}
            {live && onStop && (
              <button type="button" className="nr-stop" aria-label="Stop agent" onClick={onStop}>
                <Square size={12} fill="currentColor" />
              </button>
            )}
          </div>
          {tasks.length > 0 && (
            <details className="nr-plan">
              <summary>
                <ListChecks size={15} />
                Plan{" "}
                <span>
                  {finished}/{tasks.length} done
                  {blocked > 0 && ` · ${blocked} failed`}
                  {skipped > 0 && ` · ${skipped} stopped or skipped`}
                </span>
                <span className="nr-track" aria-hidden="true">
                  <i style={{ transform: `scaleX(${finished / tasks.length})` }} />
                </span>
                <ChevronRight size={13} className="nr-chevron" />
              </summary>
              <ol aria-label="Task plan">{tasks.map(renderRow)}</ol>
            </details>
          )}
          {events.length > 0 && (
            <div id={bodyId} className="bw-x-collapse" data-open={open} inert={!open}>
              <div>
                {live && (all || timeline.length < events.length) && (
                  <button className="nr-history" type="button" onClick={() => setAll(!all)}>
                    {all ? "Show recent activity" : `Show all ${events.length} events`}
                  </button>
                )}
                <ol className="nr-events" aria-label="Agent activity">
                  {timeline.map(renderRow)}
                </ol>
              </div>
            </div>
          )}
          {live ? (
            checkpoint(events)
          ) : (
            <Report summary={summary} rows={events} activity={activity} />
          )}
        </section>
      )}
    </div>
  );
}
