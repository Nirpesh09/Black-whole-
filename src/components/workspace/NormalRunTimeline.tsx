import { useState } from "react";
import { Check, ChevronDown, CircleAlert } from "lucide-react";
import type { Activity, AnyPart } from "@/components/agent/activity";
import { BuildRunIntro } from "./BuildRun";

type Row = { key: string; label: string; status: string; note?: string | null };

export function NormalRunTimeline({ parts, activity, live }: {
  parts: AnyPart[];
  activity: Activity;
  live: boolean;
}) {
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const show = expanded ?? live;
  const opening = parts.find(p => p?.type === "data-public-opening")?.data?.text;
  const entries = parts.find(p => p?.type === "data-timeline")?.entries;
  const events: string[] = Array.isArray(entries) ? entries.filter((v): v is string => typeof v === "string") : [];
  const rows: Row[] = activity.tasks.length
    ? activity.tasks.map((t, i) => ({ key: `task-${i}-${t.title}`, label: t.title, status: t.status, note: t.note }))
    : activity.steps.map(s => ({ key: s.key, label: s.label, status: s.status, note: s.error || s.path }));
  if (!rows.length) {
    for (const [i, line] of events.entries()) {
      if (!line.startsWith("→ ")) continue;
      const latest = i === events.length - 1;
      rows.push({ key: `event-${i}-${line}`, label: line.slice(2), status: live && latest ? "running" : "recorded" });
    }
  }
  const lastEvent = events[events.length - 1];
  const update = live && lastEvent && /^(✓|⚠|↻|⏸)/u.test(lastEvent) ? lastEvent : null;
  return (
    <div className="bw-sequence">
      {live && !rows.length && (
        <div className="bw-thinking" role="status">
          <span className="bw-orbit" aria-hidden="true"><i /></span>Thinking
        </div>
      )}
      {typeof opening === "string" ? <p className="bw-opening">{opening}</p> : <BuildRunIntro parts={parts} />}
      {rows.length > 0 && (
        <section className="bw-log">
          <button type="button" aria-expanded={show} onClick={() => setExpanded(!show)}>
            {live ? "Agent activity" : "Work summary"}
            <span>{rows.length} {rows.length === 1 ? "step" : "steps"}</span>
            <ChevronDown className="bw-work-chevron" aria-hidden="true" />
          </button>
          {show && <ol>
            {rows.map(row => {
              const active = live && row.status === "running";
              const failed = row.status === "failed" || row.status === "error";
              return <li key={row.key} data-active={active} data-error={failed}>
                <span className="bw-node" aria-hidden="true">
                  {row.status === "done" ? <Check /> : failed ? <CircleAlert /> : <i />}
                </span>
                <div><span className="sr-only">{active ? "In progress" : row.status}. </span>{row.label}
                  {row.note && <small>{row.note}</small>}
                </div>
              </li>;
            })}
          </ol>}
        </section>
      )}
      {update && <p className="bw-result" key={update}>{update}</p>}
    </div>
  );
}
