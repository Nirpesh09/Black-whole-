import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  Circle,
  Copy,
  FileText,
  Search,
  Square,
  SquareTerminal,
  X,
} from "lucide-react";
import type { Activity, AnyPart } from "@/components/agent/activity";
import { asText } from "@/components/agent/activity";
import { BuildRunIntro } from "./BuildRun";
import { summaryFromParts } from "@/lib/agent-run-summary";

//** Progress comes from public activity and tool events, never raw model reasoning. */
type Row = {
  id: string;
  kind: "tool" | "step" | "research";
  tool?: string;
  label: string;
  preview: string;
  status: "running" | "done" | "error" | "cancelled" | "recorded";
  detail: string;
  exitCode?: number;
};

function toolIcon(tool?: string) {
  if (!tool) return SquareTerminal;
  if (/search|browse|fetch|crawl/.test(tool)) return Search;
  if (/read|write|patch|file|build_website/.test(tool)) return FileText;
  return SquareTerminal;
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
    if (type === "data-step" && p.data?.id) {
      const d = p.data;
      put({
        id: `step-${d.id}`,
        kind: "tool",
        tool: d.group,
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
    if (type.startsWith("tool-")) {
      const tool = type.slice(5);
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
        preview: cmd ? (cmd.split("\n")[0] ?? "").slice(0, 80) : "",
        status,
        exitCode: exit,
        detail: [cmd && `$ ${cmd}`, p.errorText, out !== undefined && asText(pretty(out), 4000)]
          .filter(Boolean)
          .join("\n\n"),
      });
    }
  }
  // Background polling carries recorded lines and tasks, not tool parts.
  // Prefer detailed operation parts when present so they never render twice.
  if (!rows.some((r) => r.kind === "tool")) {
    for (const step of activity.steps) {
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
    if (!activity.steps.length) {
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
        const cancelled = /^■/.test(entry);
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
  activity.tasks.forEach((task, i) => {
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

function Pulse() {
  return (
    <span className="relative inline-flex h-2 w-2 shrink-0" aria-hidden="true">
      <span className="absolute inset-0 rounded-full bg-emerald-500/35 motion-safe:animate-ping" />
      <span className="relative h-full w-full rounded-full bg-emerald-500" />
    </span>
  );
}

function TimelineRow({ row, duration }: { row: Row; duration?: number }) {
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();
  const Icon = toolIcon(row.tool);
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
      <Icon aria-hidden="true" className="size-3.5 shrink-0 opacity-75" />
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
    <li className="min-w-0 border-l border-border pl-2">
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
          {row.status === "done" && (
            <Check className="size-3.5 text-emerald-500" aria-label="Completed" />
          )}
          {row.status === "error" && (
            <X className="size-3.5 text-destructive" aria-label="Failed" />
          )}
          {row.status === "cancelled" && <span>Cancelled</span>}
          {row.status === "running" && (
            <>
              <Circle className="size-2 fill-emerald-500 text-emerald-500" aria-hidden="true" />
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
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words pr-6 font-mono text-[11px] leading-relaxed text-muted-foreground">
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
  const times = useObservedTimes(rows);
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const bodyId = useId();

  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [live]);

  const open = expanded ?? live;
  const current = [...rows].reverse().find((row) => row.status === "running");
  const eventCount = rows.length;
  const recordedDuration = summary && summary.durationMs > 0 ? summary.durationMs : null;
  const duration = live && startedAt ? Math.max(0, now - startedAt) : recordedDuration;
  const label = live ? (current?.label ?? "Working") : "Activity";
  const metadata = [
    duration !== null ? durationLabel(duration) : "",
    eventCount > 0 ? `${eventCount} event${eventCount === 1 ? "" : "s"}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="min-w-0 space-y-2">
      {typeof opening === "string" ? (
        <p className="bw-opening">{opening}</p>
      ) : (
        <BuildRunIntro parts={parts} />
      )}
      {(eventCount > 0 || live) && (
        <section
          className="min-w-0 rounded-lg border border-border bg-background"
          aria-label="Agent execution"
        >
          <div className="flex min-w-0 items-center gap-2 px-2.5 py-2">
            {live ? (
              <Pulse />
            ) : (
              <SquareTerminal
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            )}
            <span className="sr-only" role="status" aria-atomic="true">
              {label}
            </span>
            {eventCount > 0 ? (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={bodyId}
                onClick={() => setExpanded(!open)}
                className="group flex min-w-0 flex-1 items-center gap-1.5 rounded text-left focus-visible:outline focus-visible:outline-ring"
              >
                <span className="flex-1 truncate text-[12.5px] font-medium text-foreground">
                  {label}
                </span>
                {metadata && (
                  <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                    {metadata}
                  </span>
                )}
                <ChevronRight
                  className="size-3 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none group-aria-expanded:rotate-90"
                  aria-hidden="true"
                />
              </button>
            ) : (
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="flex-1 truncate text-[12.5px] font-medium text-foreground">
                  {label}
                </span>
                {metadata && (
                  <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                    {metadata}
                  </span>
                )}
              </div>
            )}
            {live && onStop && (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop agent"
                className="p-1 text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-ring"
              >
                <Square className="size-3" aria-hidden="true" />
              </button>
            )}
          </div>
          {eventCount > 0 && (
            <div
              id={bodyId}
              inert={!open}
              className={`grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
            >
              <div className="min-h-0 overflow-hidden">
                <ol className="pb-2 pl-3 pr-2" aria-label="Agent activity">
                  {rows.map((row) => {
                    const time = times.get(row.id);
                    const end =
                      time?.end ??
                      (time && row.status !== "running" ? performance.now() : undefined);
                    return (
                      <TimelineRow
                        key={row.id}
                        row={row}
                        duration={time && end !== undefined ? (end - time.start) / 1000 : undefined}
                      />
                    );
                  })}
                </ol>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
