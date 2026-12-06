import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Copy, Search, SquareTerminal, Brain, FileText, Square } from "lucide-react";
import type { Activity, AnyPart } from "@/components/agent/activity";
import { asText } from "@/components/agent/activity";
import { BuildRunIntro } from "./BuildRun";
import { MorphSpinner, WorkingWord } from "@/components/agent/anim/AgentAnimation";

/**
 * Normal Agent execution timeline (Black Whole Agent Animation Specification v1.0).
 * Rows are derived only from real streamed parts: `reasoning` parts become
 * progress stages, tool parts / data-step parts become tool rows that update
 * in place by id. Durations are real client-observed times; nothing simulated.
 */
type Row = {
  id: string;
  kind: "thinking" | "tool" | "step" | "research";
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
  try { return JSON.stringify(v, null, 2); } catch { return String(v); }
}

export function rowsFromParts(parts: AnyPart[], live: boolean, activity: Activity): Row[] {
  const rows: Row[] = [];
  const index = new Map<string, number>();
  const put = (r: Row) => {
    const at = index.get(r.id);
    if (at === undefined) { index.set(r.id, rows.length); rows.push(r); } else rows[at] = r;
  };
  let reasoningN = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const type: string = p?.type ?? "";
    if (type === "reasoning" && typeof p.text === "string" && p.text.trim()) {
      const text = p.text.trim();
      // A stage is live while it's the newest part of a running message.
      const streamingStage = live && (p.state === "streaming" || i === parts.length - 1);
      const first = text.split("\n").find((l: string) => l.trim()) ?? "";
      put({
        id: `think-${reasoningN++}`,
        kind: "thinking",
        label: streamingStage ? "Thinking..." : "Thinking process",
        preview: first.replace(/[#*_`>]/g, "").slice(0, 90),
        status: streamingStage ? "running" : "done",
        detail: text,
      });
      continue;
    }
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
        status: live && i === parts.length - 1 ? "running" : "done",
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
    if (type === "data-step" && p.data?.id) {      const d = p.data;
      put({
        id: `step-${d.id}`, kind: "tool", tool: d.group, label: d.label,
        preview: d.detail || d.path || "",
        status: d.status === "error" ? "error" : d.status === "done" ? "done" : (live ? "running" : "cancelled"),
        detail: [d.detail, d.path, d.error].filter(Boolean).join("\n"),
      });
      continue;
    }
    if (type.startsWith("tool-")) {
      const tool = type.slice(5);
      if (tool === "set_phase" || tool === "update_tasks") continue;
      const state: string = p.state ?? "";
      const out = p.output;
      const exit = typeof out?.exitCode === "number" ? out.exitCode : typeof out?.exit_code === "number" ? out.exit_code : undefined;
      const failed = state === "output-error" || (exit !== undefined && exit !== 0);
      const done = state === "output-available";
      const status: Row["status"] = failed ? "error" : done ? "done" : live ? "running" : "cancelled";
      const input = p.input ?? p.args;
      const cmd = typeof input?.command === "string" ? input.command : typeof input?.query === "string" ? input.query : typeof input?.path === "string" ? input.path : "";
      const nice = tool.replace(/_/g, " ");
      const isShell = /bash|shell|command|run_/.test(tool);
      put({
        id: `tool-${p.toolCallId ?? i}`,
        kind: "tool",
        tool,
        label: status === "running"
          ? `${isShell ? "Running" : "Using"} ${nice}...`
          : status === "error" ? `${nice} failed` : status === "cancelled" ? `${nice} cancelled` : isShell ? "Ran bash" : nice.charAt(0).toUpperCase() + nice.slice(1),
        preview: cmd ? (cmd.split("\n")[0] ?? "").slice(0, 80) : "",
        status,
        exitCode: exit,
        detail: [cmd && `$ ${cmd}`, p.errorText, out !== undefined && asText(pretty(out), 4000)].filter(Boolean).join("\n\n"),
      });
    }
  }
  // Background polling carries recorded lines and tasks, not tool parts.
  // Prefer detailed operation parts when present so they never render twice.
  if (!rows.some(r => r.kind === "tool")) {
    for (const step of activity.steps) {
      put({
        id: step.key, kind: step.kind === "tool" ? "tool" : "step",
        tool: step.group, label: step.label, preview: step.detail ?? step.path ?? "",
        status: step.status === "running" && !live ? "cancelled" : step.status,
        detail: [step.detail, step.path, step.error, pretty(step.input), pretty(step.output)].filter(Boolean).join("\n"),
      });
    }
    if (!activity.steps.length) {
      const entries = parts.flatMap(p => p?.type === "data-timeline" && Array.isArray(p.entries)
        ? p.entries.filter((entry: unknown): entry is string => typeof entry === "string" && !!entry.trim()) : []) as string[];
      entries.forEach((entry, i) => {
        const done = /^✓/.test(entry);
        const failed = /^[✗❌⚠]/.test(entry);
        const cancelled = /^■/.test(entry);
        put({
          id: `timeline-${i}`, kind: "step", label: entry.replace(/^[→✓✗❌⚠■▶]\s*/, ""), preview: "",
          status: failed ? "error" : cancelled ? "cancelled" : done ? "done" : live && i === entries.length - 1 ? "running" : "recorded",
          detail: entry,
        });
      });
    }
  }
  activity.tasks.forEach((task, i) => {
    put({
      id: `task-${i}`, kind: "step", label: task.title, preview: task.note ?? "",
      status: task.status === "failed" ? "error" : task.status === "done" ? "done"
        : task.status === "skipped" ? "cancelled" : task.status === "running" ? (live ? "running" : "cancelled") : "recorded",
      detail: [task.title, task.status, task.note].filter(Boolean).join("\n"),
    });
  });
  return rows;
}

/** Real observed start/finish timestamps per row id (client-side, monotonic). */
function useRowTimes(rows: Row[]) {
  const ref = useRef(new Map<string, { start: number; end?: number }>());
  const now = performance.now();
  for (const r of rows) {
    let t = ref.current.get(r.id);
    if (!t) { t = { start: now }; ref.current.set(r.id, t); }
    if (r.status !== "running" && t.end === undefined) t.end = now;
  }
  return ref.current;
}

function Particles({ burst }: { burst: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!burst) return;
    const c = ref.current;
    if (!c || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr;
    const ps = Array.from({ length: 120 }, () => ({
      x: c.width * (0.1 + Math.random() * 0.7), y: Math.random() * c.height,
      vx: (Math.random() - 0.5) * 28 * dpr, vy: (Math.random() - 0.5) * 18 * dpr,
      a: Math.random() * 0.45, r: (0.4 + Math.random()) * dpr,
    }));
    const start = performance.now();
    let raf = 0;
    const draw = (t: number) => {
      const f = Math.min(1, (t - start) / 550);
      ctx.clearRect(0, 0, c.width, c.height);
      if (f >= 1) return;
      for (const p of ps) {
        ctx.fillStyle = `rgba(160,155,195,${p.a * (1 - f)})`;
        ctx.beginPath(); ctx.arc(p.x + p.vx * f, p.y + p.vy * f, p.r, 0, Math.PI * 2); ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [burst]);
  return <canvas ref={ref} className="bw-x-particles" aria-hidden="true" />;
}

function TimelineRow({ row, time, onStop }: { row: Row; time?: { start: number; end?: number }; onStop?: () => void }) {
  const [open, setOpen] = useState<boolean | null>(null);
  const [burst, setBurst] = useState(0);
  const expanded = open ?? ((row.kind === "thinking" || row.kind === "research") && row.status === "running");
  const running = row.status === "running";
  const Icon = row.kind === "thinking" ? Brain : toolIcon(row.tool);
  const secs = time?.end !== undefined ? (time.end - time.start) / 1000 : null;
  return (
    <li className="bw-x-row" data-kind={row.kind} data-status={row.status}>
      <div className="bw-x-head">
        <button
          type="button"
          className="bw-x-toggle"
          aria-expanded={expanded}
          onClick={() => { setOpen(!expanded); setBurst(b => b + 1); }}
        >
          <ChevronRight className="bw-x-chev" aria-hidden="true" />
          <Icon className="bw-x-icon" aria-hidden="true" />
          <span className="bw-x-label">{row.label}</span>
          {running && row.kind === "thinking" && <span className="bw-x-dot" aria-hidden="true" />}
          {row.preview && <span className="bw-x-preview">{row.preview}</span>}
        </button>
        <span className="bw-x-meta">
          {running && onStop && row.kind === "tool" ? (
            <button type="button" className="bw-x-stop" aria-label="Stop agent" onClick={onStop}><Square aria-hidden="true" /></button>
          ) : null}
          {!running && secs !== null && secs >= 0.05 && <span className="bw-x-dur">{secs.toFixed(1)}s</span>}
          {row.exitCode !== undefined && !running && (
            <span className="bw-x-exit" data-ok={row.exitCode === 0}>exit {row.exitCode}</span>
          )}
          {row.status === "cancelled" && <span className="bw-x-exit" data-ok="false">Cancelled</span>}
        </span>
        <Particles burst={burst} />
      </div>
      <div className="bw-x-collapse" data-open={expanded} inert={!expanded}>
        <div>
          {row.detail ? (
            <div className={row.kind === "thinking" ? "bw-x-stream" : "bw-x-detail"}>
              {row.kind === "tool" && (
                <button type="button" className="bw-x-copy" aria-label="Copy details" onClick={() => void navigator.clipboard?.writeText(row.detail)}>
                  <Copy aria-hidden="true" />
                </button>
              )}
              {row.detail}
            </div>
          ) : <div className="bw-x-detail">{running ? "In progress" : "No output"}</div>}
        </div>
      </div>
    </li>
  );
}

function SessionHeader({ startedAt, tools, stages, live, frozen }: { startedAt?: number; tools: number; stages: number; live: boolean; frozen: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [live]);
  const secs = frozen ?? (startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : null);
  const t = secs === null ? null : secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, "0")}s`;
  const bits = [live ? `Working${t ? ` ${t}` : ""}` : `Worked${t ? ` ${t}` : ""}`];
  if (tools) bits.push(`${tools} tool call${tools === 1 ? "" : "s"}`);
  if (stages) bits.push(`${stages} progress stage${stages === 1 ? "" : "s"}`);
  return (
    <div className="bw-x-session" data-live={live}>
      <span className="bw-x-session-dot" aria-hidden="true" />
      <span>{bits.join(" · ")}{live ? "..." : ""}</span>
    </div>
  );
}

export function NormalRunTimeline({ parts, activity, live, startedAt, onStop }: {
  parts: AnyPart[];
  activity: Activity;
  live: boolean;
  startedAt?: number;
  onStop?: () => void;
}) {
  const rows = useMemo(() => rowsFromParts(parts, live, activity), [parts, live, activity]);
  const times = useRowTimes(rows);
  const opening = parts.find(p => p?.type === "data-public-opening")?.data?.text;
  const tools = rows.filter(r => r.kind === "tool").length;
  const stages = rows.filter(r => r.kind !== "tool").length;
  // Freeze the run timer on the terminal event.
  const frozenRef = useRef<number | null>(null);
  if (live) frozenRef.current = null;
  else if (frozenRef.current === null && startedAt) frozenRef.current = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));

  return (
    <div className="bw-x" data-live={live}>
      {typeof opening === "string" ? <p className="bw-opening">{opening}</p> : <BuildRunIntro parts={parts} />}
      {(rows.length > 0 || live) && (
        <SessionHeader startedAt={startedAt} tools={tools} stages={stages} live={live} frozen={live ? null : frozenRef.current} />
      )}
      {rows.length > 0 && (
        <ol className="bw-x-list" aria-label="Agent activity">
          {rows.map(r => <TimelineRow key={r.id} row={r} time={times.get(r.id)} onStop={live ? onStop : undefined} />)}
        </ol>
      )}
      {live && (
        <div className="bw-x-working" role="status">
          <MorphSpinner active />
          <WorkingWord active />
          <span aria-hidden="true">...</span>
          <span className="sr-only">Agent is working</span>
        </div>
      )}
    </div>
  );
}
