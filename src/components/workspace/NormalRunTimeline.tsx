import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, CircleAlert } from "lucide-react";
import type { Activity, AnyPart } from "@/components/agent/activity";
import { missionPhaseLabel } from "@/lib/agent-phase";
import type { MissionRunOutcome } from "@/lib/mission-run-state";
import { TEAM_SPECIALISTS, type TeamReview } from "@/lib/normal-agent-team";
import { BuildRunIntro } from "./BuildRun";
import { ExecutionLog } from "./ExecutionLog";
import { MissionMark, OUTCOME_LABEL } from "./MissionControlStatus";
import type { ExecutionEvent } from "@/lib/execution-log";

type Row = { key: string; label: string; status: string; note?: string | null };

const TOOL_ACTIONS: Record<string, string> = {
  read_file: "Reading",
  write_file: "Writing",
  apply_patch: "Editing",
  run_command: "Running a command",
  run_tests: "Running tests",
  run_checks: "Checking project files",
  verify_preview: "Auditing the preview",
  browser_open: "Opening the browser",
};

export type NormalToolAction = { id: string; label: string };

export function activeNormalTool(log: ExecutionEvent[]): NormalToolAction | undefined {
  const event = log
    .slice()
    .reverse()
    .find((entry) => !entry.kind && entry.status === "running");
  if (!event || event.kind) return;
  const label = TOOL_ACTIONS[event.tool] ?? event.tool.replaceAll("_", " ");
  const path =
    event.path ??
    (["read_file", "write_file", "apply_patch"].includes(event.tool) ? "project files" : "");
  return { id: event.id, label: path ? `${label} ${path}` : label };
}

export function NormalRunTimeline({
  parts,
  activity,
  live,
  log = [],
  toolAction = activeNormalTool(log),
  waiting,
  outcome,
}: {
  parts: AnyPart[];
  activity: Activity;
  live: boolean;
  log?: ExecutionEvent[];
  toolAction?: NormalToolAction;
  waiting?: string;
  outcome?: MissionRunOutcome | null;
}) {
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const [markInView, setMarkInView] = useState(false);
  const nowRef = useRef<HTMLDivElement>(null);
  const showNow = Boolean(live || waiting || outcome);
  useEffect(() => {
    const card = nowRef.current;
    if (!card || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setMarkInView(entry.intersectionRatio >= 0.6),
      { threshold: 0.6 },
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, [showNow]);
  const show = expanded ?? live;
  const reviews = new Map<TeamReview["id"], TeamReview>();
  for (const part of parts) {
    if (part?.type === "data-team-review" && part.data) {
      const review = part.data as TeamReview;
      reviews.set(review.id, review);
    }
  }
  const opening = parts.find((p) => p?.type === "data-public-opening")?.data?.text;
  const entries = parts.find((p) => p?.type === "data-timeline")?.entries;
  const events: string[] = Array.isArray(entries)
    ? entries.filter((v): v is string => typeof v === "string")
    : [];
  const rows: Row[] = [
    ...activity.tasks.map((t, i) => ({
      key: `task-${i}-${t.title}`,
      label: t.title,
      status: t.status,
      note: t.note,
    })),
    ...activity.steps.map((s) => ({
      key: s.key,
      label: s.label,
      status: s.status,
      note: s.error || s.path || s.detail,
    })),
  ];
  if (!rows.length) {
    for (const [i, line] of events.entries()) {
      if (!line.startsWith("→ ")) continue;
      rows.push({
        key: `event-${i}-${line}`,
        label: line.slice(2),
        status: "recorded",
      });
    }
  }
  const lastEvent = events[events.length - 1];
  const activeRow = rows.find((row) => row.status === "running");
  const phase = activity.phase?.phase;
  const nowLabel =
    waiting ||
    (outcome && OUTCOME_LABEL[outcome]) ||
    toolAction?.label ||
    activeRow?.label ||
    (phase ? missionPhaseLabel(phase) : "Waiting for the next activity update");
  const actionKey =
    waiting ?? outcome ?? toolAction?.id ?? activeRow?.key ?? phase ?? "between-actions";
  const acting = live && !waiting && Boolean(toolAction || activeRow);
  const update = live && lastEvent && /^(✓|⚠|↻|⏸)/u.test(lastEvent) ? lastEvent : null;
  return (
    <div className="bw-sequence">
      {showNow && (
        <div
          ref={nowRef}
          className="bw-now"
          data-running={acting}
          data-live-glow={acting && markInView}
          data-outcome={outcome ?? undefined}
          data-waiting={Boolean(waiting)}
        >
          <MissionMark outcome={outcome} />
          <div className="bw-now-content" aria-live={acting ? "polite" : "off"}>
            {!outcome && <span className="bw-now-tag">Now</span>}
            <strong className="bw-now-action" key={actionKey}>
              {nowLabel}
            </strong>
            {waiting === "Reconnecting" && lastEvent && <p>Last update · {lastEvent}</p>}
          </div>
          {acting && <span className="bw-now-highlight" key={actionKey} aria-hidden="true" />}
        </div>
      )}
      {activity.skills.length > 0 && (
        <details className="mission-skills">
          <summary>
            Selected skills <span>{activity.skills.length}</span>
          </summary>
          <ul>
            {activity.skills.map((skill) => (
              <li key={skill.id}>
                <strong>{skill.name}</strong>
                <p>{skill.teaches}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
      {reviews.size > 0 && (
        <details className="rounded-xl border border-border px-3 py-2" open={live}>
          <summary className="cursor-pointer text-sm font-medium">Agent Team</summary>
          <ul className="mt-3 space-y-3" aria-label="Specialist reviews">
            {TEAM_SPECIALISTS.map(({ id, label }) => {
              const review = reviews.get(id);
              if (!review) return null;
              const status =
                review.status === "done"
                  ? "Report ready"
                  : review.status === "running" && live
                    ? "Reviewing"
                    : "Unavailable";
              return (
                <li key={id} className="border-t border-border pt-2">
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <span className="font-medium">{label}</span>
                    <span className="text-xs text-muted-foreground" role="status">
                      {status}
                    </span>
                  </div>
                  {review.detail && (
                    <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-muted-foreground">
                      {review.detail}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
      {log.length > 0 && <ExecutionLog events={log} busy={live && !waiting} />}
      {typeof opening === "string" ? (
        <p className="bw-opening">{opening}</p>
      ) : (
        !live && <BuildRunIntro parts={parts} />
      )}
      {rows.length > 0 && (!live || !log.length) && (
        <section className="bw-log">
          <button type="button" aria-expanded={show} onClick={() => setExpanded(!show)}>
            {live ? "Agent activity" : "Work summary"}
            <span>
              {rows.length} {rows.length === 1 ? "step" : "steps"}
            </span>
            <ChevronDown className="bw-work-chevron" aria-hidden="true" />
          </button>
          {show && (
            <ol>
              {rows.map((row) => {
                const active = live && row.status === "running";
                const failed = row.status === "failed" || row.status === "error";
                return (
                  <li key={row.key} data-active={active} data-error={failed}>
                    <span className="bw-node" aria-hidden="true">
                      {row.status === "done" ? <Check /> : failed ? <CircleAlert /> : <i />}
                    </span>
                    <div>
                      <span className="sr-only">{active ? "In progress" : row.status}. </span>
                      {row.label}
                      {row.note && <small>{row.note}</small>}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}
      {update && (
        <p className="bw-result" key={update}>
          {update}
        </p>
      )}
    </div>
  );
}
