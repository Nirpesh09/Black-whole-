import { WorkSignature } from "./WorkSignature";
import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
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
  Square,
  SquareTerminal,
  X,
} from "lucide-react";
import type { Activity, AnyPart } from "@/components/agent/activity";
import { asText } from "@/components/agent/activity";
import { fileAction, projectPaths } from "@/lib/workspace-steps";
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
  if (/^(writing|editing|wrote|changed|created) /.test(name)) return "write";
  if (/^read(ing)? /.test(name)) return "read";
  if (/^retry|^continuing|^↻/.test(name) || row.detail.startsWith("↻")) return "retry";
  if (/skill|memory|memories|remember|recall|learn about user|reflect on run|teach|working preferences|saved context/.test(name))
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
  const explicit = parts.some((p) => p?.type === "data-live-action");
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
        paths: projectPaths(d),
        label: d.label,
        preview: d.detail || d.path || "",
        status:
          d.status === "error"
            ? "error"
            : d.status === "done"
              ? "done"
              : d.status === "running"
                ? live
                  ? "running"
                  : "cancelled"
                : "recorded",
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
        out?.success === false ||
        denied ||
        out?.ok === false ||
        out?.applied === false ||
        out?.written === false ||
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
      const outputPaths =
        done &&
        (tool === "apply_patch" ||
          tool === "write_file" ||
          tool === "read_file" ||
          (tool === "build_website" && out?.diffs))
          ? projectPaths(out)
          : [];
      const paths = outputPaths.length ? outputPaths : projectPaths(input);
      const action =
        fileAction(tool, done ? out : input, done) ??
        (done ? fileAction(tool, input, true) : undefined);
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
          action && (status === "done" || status === "running")
            ? action
            : status === "running"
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
                : live && !explicit && i === entries.length - 1 && /^[→▶↻]/.test(entry)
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

function StepLabel({ text }: { text: string }) {
  const file = /^(Reading|Read|Editing|Changed|Writing|Wrote|Created) ([^\s]+\.[a-zA-Z0-9]+)$/.exec(
    text,
  );
  return file ? (
    <>
      {file[1]}{" "}
      <code className="ink-path">
        {file[2].split("/").map((part, i) => (
          <Fragment key={i}>
            {i > 0 && (
              <>
                /<wbr />
              </>
            )}
            {part}
          </Fragment>
        ))}
      </code>
    </>
  ) : (
    <>{text}</>
  );
}

// Only a transition observed in this mounted row gets a completion breath.
// Scrolling back into history or expanding older steps never replays successes.
function Step({ row, duration, fresh }: { row: Row; duration?: number; fresh: boolean }) {
  const previous = useRef(row.status);
  const mark = useRef<SVGSVGElement>(null);
  const [settling, settle] = useState(false);
  useEffect(() => {
    if (
      row.status === "done" &&
      (fresh || previous.current === "running") &&
      mark.current?.getClientRects().length &&
      !mark.current.closest("details.ink-plan:not([open])")
    ) {
      settle(true);
    }
    previous.current = row.status;
  }, [row.status, fresh]);
  useEffect(() => {
    if (!settling) return;
    // A collapsed, paused or reduced-motion row may never fire animationend.
    const expiry = window.setTimeout(() => settle(false), 980);
    return () => window.clearTimeout(expiry);
  }, [settling]);
  const Icon = marks[motionKind(row)];
  const preview =
    row.preview &&
    !row.label.includes(row.preview) &&
    !(row.paths?.length && row.label.includes(row.paths[0]))
      ? row.preview
      : "";
  const content = (
    <>
      <Icon size={15} aria-hidden="true" />
      <span>
        <StepLabel text={row.label} />
        {preview && <code>{preview}</code>}
      </span>
      {duration != null && duration >= 0.1 && <small>{duration.toFixed(1)}s</small>}
      {row.exitCode != null && <small>exit {row.exitCode}</small>}
      {row.status === "done" && (
        <Check
          size={15}
          ref={mark}
          aria-label="Completed"
          data-settle={settling}
          onAnimationEnd={() => settle(false)}
        />
      )}
      {row.status === "error" && <X size={15} aria-label="Failed" />}
      {row.status === "cancelled" && (
        <small>{row.detail.includes("skipped") ? "Skipped" : "Stopped"}</small>
      )}
      {row.status === "running" && <small>Active</small>}
    </>
  );
  return (
    <li className="ink-step" data-status={row.status}>
      {row.detail && row.detail !== row.label && !row.id.startsWith("timeline-") ? (
        <details>
          <summary>
            {content}
            <ChevronRight aria-hidden size={13} />
          </summary>
          <div>
            <button
              type="button"
              title="Copy details"
              aria-label="Copy details"
              onClick={() => void navigator.clipboard?.writeText(row.detail).catch(() => {})}
            >
              <Copy size={14} />
            </button>
            <pre tabIndex={0}>{row.detail}</pre>
          </div>
        </details>
      ) : (
        <div>{content}</div>
      )}
    </li>
  );
}

export function Pulse() {
  return <span aria-hidden="true" className="ink-pulse" />;
}

function durationLabel(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function count(n: number, noun: string) {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

function Clock({ start, heartbeat }: { start?: number; heartbeat?: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);
  const quiet = heartbeat && now - heartbeat >= 15000;
  return (
    <span className="ink-clock" data-quiet-server={!!quiet}>
      {start ? durationLabel(Math.max(0, now - start)) : "Live"}
      {quiet ? ` · Server updated ${durationLabel(now - heartbeat)} ago` : ""}
    </span>
  );
}

export function StartingRun({ startedAt }: { startedAt?: number }) {
  return (
    <div className="ink-current" data-live="true" data-kind="think" role="status">
      <span>Sending request</span> <Clock start={startedAt} />
    </div>
  );
}

function currentTitle(row: Row | undefined, kind: keyof typeof marks, active: Row[]) {
  if (!row) return "Waiting for an update";
  const paths = new Set(
    active.filter((r) => ["files", "write"].includes(motionKind(r))).flatMap((r) => r.paths ?? []),
  );
  if ((kind === "write" || kind === "files") && paths.size > 1)
    return `Writing ${paths.size} files`;
  if (row.tool === "write_file" && row.paths?.length) return `Writing ${row.paths[0]}`;
  if (row.tool === "read_file" && row.paths?.length) return `Reading ${row.paths[0]}`;
  if (row.tool === "run_command") return "Running a command";
  if (row.tool === "apply_patch") return row.paths?.length ? row.label : "Applying edits";
  if (row.tool === "build_website") return "Building the site";
  if (row.tool === "diagnose") return "Tracing the issue";
  if (row.tool === "run_checks") return "Running checks";
  if (row.tool === "verify_preview") return "Checking the preview";
  if (row.tool === "use_skills") return "Loading skills";
  if (row.tool === "remember" || row.tool === "learn_about_user") return "Suggesting a preference";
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
    <div className="ink-report">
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
            <div key={i} className="ink-file">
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

function PublicParagraph({ text, animate }: { text: string; animate: boolean }) {
  // Keep earlier words mounted. Only new spans fade, even on repeated polls.
  const [batch, setBatch] = useState({ text, base: animate ? 0 : text.length });
  if (batch.text !== text) {
    setBatch({
      text,
      base: text.startsWith(batch.text) ? batch.text.length : text.length,
    });
  }
  const base = batch.base;
  if (!animate && text === batch.text && base === text.length)
    return <p className="ink-opening ink-public">{text}</p>;
  const words = text.match(/\s*\S+\s*/gu) ?? [];
  let index = 0;
  return (
    <p className="ink-opening ink-public">
      {words.map((word) => {
        const start = index;
        index += word.length;
        return (
          <span
            key={start}
            style={{
              animationDelay: Math.min(900, Math.max(0, start - base) * 5) + "ms",
            }}
            className={start >= base ? "ink-word" : undefined}
          >
            {word}
          </span>
        );
      })}
    </p>
  );
}

function groupLabel(rows: Row[]) {
  let reads = 0,
    searches = 0,
    commands = 0,
    other = 0,
    failed = 0,
    stopped = 0;
  for (const row of rows) {
    if (row.status === "error") failed++;
    else if (row.status === "cancelled") stopped++;
    else if (row.status !== "done") other++;
    else if (/^Read \d+ files — /.test(row.label)) reads += Number(row.label.split(" ")[1]);
    else if (row.tool === "read_file" || /^Read (?!\d+ files)/i.test(row.label)) reads++;
    else if (
      ["search_code", "web_search", "find_references"].includes(row.tool ?? "") ||
      /^Codebase searched/i.test(row.label)
    )
      searches++;
    else if (row.tool === "run_command" || /^run command done$/i.test(row.label)) commands++;
    else other++;
  }
  return [
    reads && "Read " + count(reads, "file"),
    searches && "searched " + count(searches, "time"),
    commands && "ran " + count(commands, "command"),
    other && count(other, "event"),
    failed && failed + " failed",
    stopped && stopped + " stopped",
  ]
    .filter(Boolean)
    .join(", ")
    .replace(/^./, (s) => s.toUpperCase());
}

function ActivityGroup({
  rows,
  renderStep,
}: {
  rows: Row[];
  renderStep: (row: Row) => React.ReactNode;
}) {
  const [expanded, toggle] = useState(false);
  const id = useId();
  const label = groupLabel(rows);
  if (!rows.length) return null;
  return (
    <div className="ink-group">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => toggle(!expanded)}
        data-warning={rows.some((r) => r.status === "error")}
      >
        <Files size={15} aria-hidden />
        <span key={label}>{label}</span>
        <ChevronRight size={14} aria-hidden />
      </button>
      <div id={id} className="ink-fold" inert={!expanded} aria-hidden={!expanded}>
        <div>
          <ol>{rows.map(renderStep)}</ol>
        </div>
      </div>
    </div>
  );
}

function LiveHistory({
  parts,
  rows,
  renderStep,
}: {
  parts: AnyPart[];
  rows: Row[];
  renderStep: (row: Row) => React.ReactNode;
}) {
  const log = parts.find((p) => p.type === "data-timeline");
  const offset = Number(log?.offset ?? 0);
  const updates: { after: number; text: string }[] = Array.isArray(log?.updates) ? log.updates : [];
  const [initial] = useState(() => new Set(updates.map(({ after }, i) => after + "-" + i)));
  let cursor = 0;
  return (
    <>
      {updates.map(({ after, text }, i) => {
        const start = cursor;
        while (cursor < rows.length) {
          const id = rows[cursor].id;
          if (id.startsWith("timeline-") && Number(id.slice(9)) + offset >= after) break;
          cursor++;
        }
        return (
          <Fragment key={after + "-" + i}>
            <ActivityGroup rows={rows.slice(start, cursor)} renderStep={renderStep} />
            <PublicParagraph text={text} animate={!initial.has(after + "-" + i)} />
          </Fragment>
        );
      })}
      <ActivityGroup rows={rows.slice(cursor)} renderStep={renderStep} />
    </>
  );
}

export function NormalRunTimeline({
  parts,
  activity,
  live,
  startedAt,
  onStop,
  detailed = false,
}: {
  parts: AnyPart[];
  activity: Activity;
  live: boolean;
  startedAt?: number;
  onStop?: () => void;
  detailed?: boolean;
}) {
  const rows = useMemo(() => rowsFromParts(parts, live, activity), [parts, live, activity]);
  const summary = useMemo(() => summaryFromParts(parts), [parts]);
  const opening = parts.find((p) => p?.type === "data-public-opening")?.data?.text;
  const heartbeat = parts.find((p) => p?.type === "data-heartbeat")?.data?.updatedAt;
  const times = useObservedTimes(rows);
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const [all, setAll] = useState(false);
  const bodyId = useId();
  const open = expanded ?? (detailed || live);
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

  const signal = parts.find((p) => p?.type === "data-live-action");
  // Only a streaming part or a server lifecycle event is evidence of thinking.
  // A heartbeat confirms connectivity, never an inference or a tool call.
  const directThinking = parts.some(
    (p) => p?.type === "reasoning" && p.state === "streaming" && p.id !== "thinking",
  );
  const directText = parts.some((p) => p?.type === "text" && p.state === "streaming");
  const waiting = "Waiting for an update";
  const [expiredStamp, expire] = useState<number>();
  useEffect(() => {
    if (!live || typeof heartbeat !== "number") return;
    const timer = window.setTimeout(
      () => expire(heartbeat),
      Math.max(0, heartbeat + 30000 - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [heartbeat, live]);
  const stale =
    typeof heartbeat === "number" &&
    (expiredStamp === heartbeat || Date.now() - heartbeat >= 30000);
  const action = signal
    ? (typeof signal.data?.label === "string" && signal.data.label.trim()) || waiting
    : directThinking
      ? "Thinking"
      : directText
        ? "Writing response"
        : current?.label.startsWith("Agent started")
          ? "Request received"
          : currentTitle(current ?? phase, current ? motionKind(current) : "think", active);
  const headline = !live ? "Run summary" : stale ? "Waiting for the server" : action;
  const moving = !stale && headline !== waiting && headline !== "Request received";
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
  // Polls append new completion lines instead of mutating tool rows. Animate
  // only a newly observed result, never the initial snapshot or a history reveal.
  const latestResult = events
    .slice()
    .reverse()
    .find((row) => row.id.startsWith("timeline-") && row.status === "done");
  const resultKey = latestResult && latestResult.id + latestResult.detail;
  const previousResult = useRef(resultKey);
  const fresh = live && resultKey !== previousResult.current;
  useEffect(() => {
    previousResult.current = resultKey;
  }, [resultKey]);
  // Keep the full log available. In compact view, omit superseded "starting"
  // lines and the tool already described by the live headline.
  const compact = events.filter(
    (row) =>
      !row.id.startsWith("timeline-") ||
      (row !== current &&
        !(row.status === "recorded" && /^→/.test(row.detail)) &&
        !(tasks.length && /^📋 Plan —/.test(row.detail))),
  );
  const visible =
    live && !all && !detailed
      ? compact.filter((row, i) => row.status === "running" || i >= compact.length - 5)
      : events;
  const omitted = compact.length - visible.length;
  const written = new Set(
    events
      .filter((row) => row.status === "done" && ["files", "write"].includes(motionKind(row)))
      .flatMap((row) => row.paths ?? []),
  );
  const renderStep = (row: Row) => {
    const time = times.get(row.id);
    const end = time?.end ?? (time && row.status !== "running" ? performance.now() : undefined);
    return (
      <Step
        key={row.id}
        row={row}
        fresh={fresh && row === latestResult}
        duration={time && end !== undefined ? (end - time.start) / 1000 : undefined}
      />
    );
  };
  const operation = signal
    ? motionKind({ id: "live", kind: "step", label: headline, detail: "", preview: "", status: "running" })
    : directThinking ? "think" : directText ? "write" : kind;
  const signature = live && moving ? (
    <WorkSignature
      kind={/memory|memories|recall|remember|saved context/i.test(headline) ? "memory" : operation}
      eventId={signal ? headline : current?.id ?? phase?.id ?? operation}
      concurrency={Math.max(active.length, current?.paths?.length ?? 0, Number(headline.match(/^Writing (\d+) files/)?.[1] ?? 1))}
    />
  ) : null;
  if (live && !detailed) {
    const history = compact.filter(
      (row) => row !== current && !row.label.startsWith("Agent started"),
    );
    const direct = parts.some((p) => p.type === "data-timeline")
      ? ""
      : parts
          .filter((p) => p.type === "text" && typeof p.text === "string")
          .map((p) => p.text)
          .join("");
    return (
      <section
        className="ink-run ink-live"
        data-live="true"
        data-kind={kind}
        aria-label="Agent execution"
      >
        {typeof opening === "string" && <PublicParagraph text={opening} animate />}
        <LiveHistory parts={parts} rows={history} renderStep={renderStep} />
        {direct && <PublicParagraph text={direct} animate />}
        {tasks.length > 0 && (
          <details className="ink-plan">
            <summary>
              Plan · {finished}/{tasks.length} done
              {blocked ? ` · ${blocked} failed` : ""}
              {skipped ? ` · ${skipped} skipped` : ""}
            </summary>
            <ol>{tasks.map(renderStep)}</ol>
          </details>
        )}
        {written.size > 0 && <p className="ink-count">{count(written.size, "file")} written</p>}
        <header>
          <div className="ink-current">
            {signature}
            <strong role="status" aria-atomic="true">
              <span key={headline} className={moving ? "ink-pulse ink-sweep" : "ink-waiting"}>
                <StepLabel text={headline} />
              </span>
            </strong>
            <Clock start={startedAt} heartbeat={heartbeat} />
          </div>
          {onStop && (
            <button
              type="button"
              className="ink-stop"
              onClick={onStop}
              aria-label="Stop agent"
              title="Stop agent"
            >
              <Square size={11} fill="currentColor" />
            </button>
          )}
        </header>
      </section>
    );
  }
  const hasSteps = !!events.length;
  const SummaryIcon = marks[kind];
  const title = (
    <>
      {signature ?? <SummaryIcon size={16} aria-hidden="true" />}
      <strong>
        <StepLabel text={headline} />
      </strong>
      {live ? (
        <Clock start={startedAt} heartbeat={heartbeat} />
      ) : summary?.durationMs ? (
        <small>{durationLabel(summary.durationMs)}</small>
      ) : null}
      {hasSteps && <ChevronRight aria-hidden size={14} />}
    </>
  );
  return (
    <>
      {!detailed &&
        (typeof opening === "string" ? (
          <p className="ink-opening">{opening}</p>
        ) : parts.some((p) => p?.type === "data-timeline") ? null : (
          <BuildRunIntro parts={parts} />
        ))}
      {(live || hasSteps || summary) && (
        <section className="ink-run" data-live={live} data-kind={kind} aria-label="Agent execution">
          <header>
            {hasSteps ? (
              <button
                type="button"
                className="ink-current"
                aria-controls={bodyId}
                aria-expanded={open}
                onClick={() => setExpanded(!open)}
              >
                {title}
              </button>
            ) : (
              <div className="ink-current">{title}</div>
            )}
            {live && onStop && (
              <button
                type="button"
                className="ink-stop"
                onClick={onStop}
                aria-label="Stop agent"
                title="Stop agent"
              >
                <Square size={11} fill="currentColor" />
              </button>
            )}
          </header>
          {tasks.length > 0 && (
            <details className="ink-plan" open={detailed || undefined}>
              <summary>
                Plan · {finished}/{tasks.length} done
                {blocked ? ` · ${blocked} failed` : ""}
                {skipped ? ` · ${skipped} skipped` : ""}
              </summary>
              <ol>{tasks.map(renderStep)}</ol>
            </details>
          )}
          {live && written.size > 0 && (
            <p className="ink-count">{count(written.size, "file")} written</p>
          )}
          {hasSteps && (
            <div id={bodyId} hidden={!open}>
              {omitted > 0 && (
                <button type="button" className="ink-earlier" onClick={() => setAll(true)}>
                  Show {omitted} earlier {omitted === 1 ? "step" : "steps"}
                </button>
              )}
              <ol>{visible.map(renderStep)}</ol>
            </div>
          )}
          {!live && <Report summary={summary} rows={events} activity={activity} />}
        </section>
      )}
    </>
  );
}
