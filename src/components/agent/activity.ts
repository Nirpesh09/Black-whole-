// Shared, REAL activity model for the normal agent.
//
// Every step here is derived from something the server actually streamed:
// an AI SDK tool part (with its real input/output/state) or a `data-step`
// part emitted immediately around a real operation. Nothing is simulated,
// pre-scripted, or padded with fake delays.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyPart = any;

export type ActivityStep = {
  key: string;
  label: string;
  detail?: string;
  status: "running" | "done" | "error";
  error?: string;
  ts?: number;
  /** Real payload for the expanded timeline (tool input / output). */
  input?: unknown;
  output?: unknown;
  kind: "tool" | "step";
  /** Real grouping key so multi-file operations collapse under one row. */
  group?: "read" | "write";
  /** Real file path when this row is a per-file sub-operation. */
  path?: string;
};

export type ActivityDiff = {
  path: string;
  status: "added" | "modified" | "removed";
  added: number;
  removed: number;
  patch: string;
};

export type ActivityTask = { title: string; status: string; note?: string | null };

export type Activity = {
  steps: ActivityStep[];
  /** Real per-file diffs returned by build_website / apply_patch (latest wins per file). */
  diffs: ActivityDiff[];
  /** Latest tracked task list streamed by update_tasks. */
  tasks: ActivityTask[];
  running: boolean;
  files: { path: string; bytes: number }[];
  searches: number;
  screenshots: string[];
  checkpoint: {
    id: string;
    at: string;
    seconds: number;
    files: { path: string; bytes: number }[];
  } | null;
  /** Real observed span between the first and last streamed step. */
  seconds: number;
};

function toolLabel(part: AnyPart): { label: string; detail?: string } {
  const name = String(part?.type ?? "").replace(/^tool-/, "");
  const input = part?.input ?? part?.args ?? {};
  switch (name) {
    case "score_prompt":
      return { label: "Scoring the brief" };
    case "enhance_prompt":
      return { label: "Enhancing the brief" };
    case "analyze_request":
      return { label: "Analysing the brief" };
    case "propose_plan":
      return { label: "Writing the build plan", detail: input?.title };
    case "web_search":
      return { label: "Searching the web", detail: input?.query };
    case "browse_website":
      return { label: "Opening in browser", detail: input?.url };
    case "check_site_online":
      return { label: "Checking site status", detail: input?.url };
    case "fetch_url":
      return { label: "Fetching", detail: input?.url };
    case "run_checks":
      return { label: "Checking the code" };
    case "run_command":
      return { label: "Running command", detail: input?.command };
    case "list_files":
      return { label: "Listing project files" };
    case "read_file":
      return { label: "Reading file", detail: input?.path };
    case "project_map":
      return { label: "Mapping the project" };
    case "search_code":
      return { label: "Searching the code", detail: input?.query };
    case "find_references":
      return { label: "Finding references", detail: input?.symbol };
    case "update_tasks":
      return { label: "Updating the task list" };
    case "apply_patch":
      return { label: "Editing files", detail: input?.reason ? String(input.reason).slice(0, 90) : undefined };
    case "build_website":
      return {
        label: "Building the site",
        detail: input?.prompt ? String(input.prompt).slice(0, 90) : undefined,
      };
    default:
      return { label: name.replace(/_/g, " ") };
  }
}

function outputDetail(part: AnyPart): string | undefined {
  const name = String(part?.type ?? "").replace(/^tool-/, "");
  const out = part?.output;
  if (!out) return undefined;
  if (name === "web_search" && Array.isArray(out.results)) return `${out.results.length} sources`;
  if (name === "read_file" && out.bytes) return `${(out.bytes / 1024).toFixed(1)} KB read`;
  if (name === "fetch_url")
    return out.error ? `failed: ${String(out.error).slice(0, 60)}` : `HTTP ${out.status} · ${(Number(out.bytes ?? 0) / 1024).toFixed(1)} KB`;
  if (name === "check_site_online")
    return out.online ? `online (HTTP ${out.status})` : "not reachable";
  if (name === "browse_website" && out.title) return String(out.title).slice(0, 80);
  if (name === "build_website" && Array.isArray(out.files))
    return `${out.files.length} files written`;
  if (typeof out.summary === "string") return out.summary.slice(0, 120);
  return undefined;
}

/** Build the activity model for one assistant message from its real parts. */
export function collectActivity(parts: AnyPart[], streaming: boolean): Activity {
  const steps: ActivityStep[] = [];
  const byId = new Map<string, number>();
  const files: { path: string; bytes: number }[] = [];
  const screenshots: string[] = [];
  let searches = 0;
  const diffMap = new Map<string, ActivityDiff>();
  let tasks: ActivityTask[] = [];
  let checkpoint: Activity["checkpoint"] = null;
  let firstTs = 0;
  let lastTs = 0;

  for (const p of parts ?? []) {
    const type: string = p?.type ?? "";

    if (type === "data-tasks" && Array.isArray(p.data?.tasks)) {
      tasks = p.data.tasks;
      continue;
    }

    if (type === "data-step" && p.data) {
      const d = p.data as {
        id: string;
        label: string;
        detail?: string;
        status: ActivityStep["status"];
        error?: string;
        ts?: number;
        group?: "read" | "write";
        path?: string;
      };
      const step: ActivityStep = {
        key: `step:${d.id}`,
        label: d.label,
        detail: d.detail,
        status: d.status,
        error: d.error,
        ts: d.ts,
        kind: "step",
        group: d.group,
        path: d.path,
      };
      if (d.ts) {
        firstTs = firstTs || d.ts;
        lastTs = Math.max(lastTs, d.ts);
      }
      const at = byId.get(step.key);
      if (at === undefined) {
        byId.set(step.key, steps.length);
        steps.push(step);
      } else {
        steps[at] = { ...steps[at], ...step };
      }
      continue;
    }

    if (!type.startsWith("tool-")) continue;

    const { label, detail } = toolLabel(p);
    const state: string = p.state ?? "";
    const status: ActivityStep["status"] =
      state === "output-error" ? "error" : state === "output-available" ? "done" : "running";

    steps.push({
      key: `tool:${p.toolCallId ?? label}:${steps.length}`,
      label,
      detail: outputDetail(p) ?? detail,
      status,
      error: p.errorText,
      input: p.input ?? p.args,
      output: p.output,
      kind: "tool",
    });

    const out = p.output;
    if (out) {
      if (Array.isArray(out.files)) {
        for (const f of out.files) if (f?.path) files.push({ path: f.path, bytes: f.bytes ?? 0 });
      }
      if (type === "tool-web_search") searches += 1;
      if (typeof out.screenshot === "string") screenshots.push(out.screenshot);
      if (out.checkpoint?.id) checkpoint = out.checkpoint;
      if (Array.isArray(out.diffs)) for (const d of out.diffs) if (d?.path) diffMap.set(d.path, d);
      if (type === "tool-update_tasks" && Array.isArray(p.input?.tasks) && !tasks.length) tasks = p.input.tasks;
    }
  }

  const running = streaming && steps.some((s) => s.status === "running");
  return {
    steps,
    diffs: [...diffMap.values()],
    tasks,
    running,
    files,
    searches,
    screenshots,
    checkpoint,
    seconds: firstTs && lastTs > firstTs ? Math.round((lastTs - firstTs) / 1000) : 0,
  };
}

export function summaryLine(a: Activity): string {
  const bits: string[] = [];
  if (a.files.length) bits.push(`Built ${a.files.length} file${a.files.length === 1 ? "" : "s"}`);
  if (a.searches) bits.push(`${a.searches} search${a.searches === 1 ? "" : "es"}`);
  if (a.screenshots.length)
    bits.push(`${a.screenshots.length} page${a.screenshots.length === 1 ? "" : "s"} opened`);
  bits.push(`${a.steps.length} step${a.steps.length === 1 ? "" : "s"}`);
  if (a.checkpoint?.seconds) bits.push(`${a.checkpoint.seconds}s`);
  else if (a.seconds) bits.push(`${a.seconds}s`);
  return bits.join(" · ");
}
