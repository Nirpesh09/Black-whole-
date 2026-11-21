import { useState } from "react";
import { Check, ChevronDown, CircleAlert } from "lucide-react";
import type { Activity, AnyPart } from "@/components/agent/activity";
import { TEAM_SPECIALISTS, type TeamReview } from "@/lib/normal-agent-team";
import { BuildRunIntro } from "./BuildRun";
import { explainStep } from "@/lib/step-explain";

type Row = { key: string; label: string; status: string; note?: string | null };

export function NormalRunTimeline({
  parts,
  activity,
  live,
}: {
  parts: AnyPart[];
  activity: Activity;
  live: boolean;
}) {
  const [expanded, setExpanded] = useState<boolean | null>(null);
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
  const rows: Row[] = activity.tasks.length
    ? activity.tasks.map((t, i) => ({
        key: `task-${i}-${t.title}`,
        label: t.title,
        status: t.status,
        note: t.note,
      }))
    : activity.steps.map((s) => ({
        key: s.key,
        label: s.label,
        status: s.status,
        note: s.error || s.path,
      }));
  if (!rows.length) {
    for (const [i, line] of events.entries()) {
      if (!line.startsWith("→ ")) continue;
      const latest = i === events.length - 1;
      rows.push({
        key: `event-${i}-${line}`,
        label: line.slice(2),
        status: live && latest ? "running" : "recorded",
      });
    }
  }
  const lastEvent = events[events.length - 1];
  const activeRow = live ? rows.find((r) => r.status === "running") : undefined;
  const nowLabel = activeRow?.label ?? (live ? lastEvent : undefined);
  const nowExplain = live ? explainStep(nowLabel) : null;
  const update = live && lastEvent && /^(✓|⚠|↻|⏸)/u.test(lastEvent) ? lastEvent : null;
  return (
    <div className="bw-sequence">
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
      {live && !rows.length && !reviews.size && (
        <div className="bw-thinking" role="status">
          <span className="bw-orbit" aria-hidden="true">
            <i />
          </span>
          {activity.phase?.note || "Waiting for run activity"}
        </div>
      )}
      {live && nowLabel && (
        <div className="bw-now" role="status" aria-live="polite">
          <span className="bw-now-tag">{activeRow ? "Now" : "Latest"}</span>
          <div>
            <strong key={nowLabel}>{nowLabel.replace(/^[→✓⚠↻⏸✕▶\s]+/u, "")}</strong>
            {nowExplain && <p>{nowExplain}</p>}
          </div>
        </div>
      )}
      {typeof opening === "string" ? (
        <p className="bw-opening">{opening}</p>
      ) : (
        <BuildRunIntro parts={parts} />
      )}
      {rows.length > 0 && (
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
                      {(() => {
                        const why = explainStep(row.label);
                        return why ? <small className="bw-why">{why}</small> : null;
                      })()}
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
