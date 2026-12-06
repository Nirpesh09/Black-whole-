// Shared, REAL activity model for the normal agent.
//
// Every step here is derived from something the server actually streamed:
// an AI SDK tool part (with its real input/output/state) or a `data-step`
// part emitted immediately around a real operation. Nothing is simulated,
// pre-scripted, or padded with fake delays.

import { PHASE_LABEL, type AgentPhase } from "@/lib/agent-phase";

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
  parent?: string;
  phase?: AgentPhase;
};

export type ActivityDiff = {
  path: string;
  status: "added" | "modified" | "removed";
  added: number;
  removed: number;
  patch: string;
};

export type ActivityTask = { title: string; status: string; note?: string | null };

/** A professional skill the agent armed for this run (real `data-skill` part). */
export type ActivitySkill = {
  id: string;
  name: string;
  category: string;
  categoryLabel?: string;
  teaches: string;
  midRun?: boolean;
};

/** A real image the agent generated (from a generate_image tool result). */
export type ActivityImage = {
  url: string;
  prompt: string;
  aspect?: string;
  model?: string;
  purpose?: string | null;
};

export type Activity = {
  steps: ActivityStep[];
  /**
   * Timeline lines from a background run (`data-timeline` parts). A
   * background run streams its progress as timeline TEXT, not tool
   * parts — so `steps` stays empty for the whole run while the timeline
   * grows to 34 stages, and every surface that counts steps (the footer
   * "Thinking · N steps", the LiveRun chip) showed 0 the entire run
   * (2026-12-05 Max re-test). Count these separately so the counter
   * reflects the run's real stages without turning timeline lines into
   * tool steps (which would double-render them in the timeline rows).
   */
  timelineEntries: string[];
  /** Real per-file diffs returned by build_website / apply_patch (latest wins per file). */
  diffs: ActivityDiff[];
  /** Latest tracked task list streamed by update_tasks. */
  tasks: ActivityTask[];
  /** The professional skills armed for this run, in arm order. */
  skills: ActivitySkill[];
  /** Real images the agent generated this run. */
  images: ActivityImage[];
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
  phase: { phase: AgentPhase; note: string; ts: number } | null;
  phases: { phase: AgentPhase; note: string; ts: number }[];
};

export type TreeNode = { step: ActivityStep; children: TreeNode[] };
export type PhaseGroup = {
  phase: AgentPhase | "other";
  label: string;
  nodes: TreeNode[];
  status: "running" | "done" | "error";
  count: number;
};

export function asText(v: unknown, max = 1600) {
  if (v == null) return "";
  const s = typeof v === "string" ? v : JSON.stringify(v, null, 2);
  return s.length > max ? `${s.slice(0, max)}\n…` : s;
}

const TOOL_PHASE: Record<string, AgentPhase | undefined> = {
  review_brief: "plan",
  propose_plan: "plan",
  ask_clarification: "plan",
  update_tasks: "plan",
  web_search: "research",
  browse_website: "research",
  browser_open: "research",
  browser_click: "research",
  browser_type: "research",
  browser_press_key: "research",
  browser_scroll: "research",
  browser_back: "research",
  browser_extract: "research",
  take_screenshot: "research",
  run_skill: "command",
  use_skills: "plan",
  generate_image: "build",
  remember: "plan",
  recall_memory: "understand",
  list_projects: "understand",
  check_site_online: "research",
  fetch_url: "research",
  list_files: "understand",
  read_file: "understand",
  project_map: "understand",
  search_code: "understand",
  find_references: "understand",
  run_checks: "verify",
  verify_preview: "verify",
  run_command: "command",
  diagnose: "debug",
  apply_patch: "build",
  build_website: "build",
  rename_file: "build",
  restore_checkpoint: "build",
  list_checkpoints: "understand",
};

function toolLabel(part: AnyPart): { label: string; detail?: string } {
  const name = String(part?.type ?? "").replace(/^tool-/, "");
  const input = part?.input ?? part?.args ?? {};
  switch (name) {
    case "review_brief":
      return { label: "Weighing the options" };
    case "propose_plan":
      return { label: "Task planned", detail: input?.title };
    case "web_search":
      return { label: "Searching the web", detail: input?.query };
    case "browse_website":
      return { label: "Opening page", detail: input?.url };
    case "browser_open":
      return { label: "Opening in the real browser", detail: input?.url };
    case "browser_click":
      return { label: "Clicking in browser", detail: `element ${input?.element ?? ""}` };
    case "browser_type":
      return { label: "Typing in browser", detail: input?.text };
    case "browser_press_key":
      return { label: "Pressing key", detail: input?.key };
    case "browser_scroll":
      return { label: "Scrolling the page" };
    case "browser_back":
      return { label: "Going back a page" };
    case "browser_extract":
      return { label: "Reading the full page" };
    case "take_screenshot":
      return { label: "Taking a screenshot", detail: input?.url };
    case "run_skill":
      return { label: "Running skill", detail: input?.skill };
    case "use_skills":
      return {
        label: "Arming skills",
        detail: Array.isArray(input?.skills) ? input.skills.join(", ") : undefined,
      };
    case "generate_image":
      return {
        label: input?.purpose ? `Generating image · ${input.purpose}` : "Generating image",
        detail: input?.prompt ? String(input.prompt).slice(0, 110) : undefined,
      };
    case "remember":
      return { label: "Saving to memory", detail: input?.content };
    case "recall_memory":
      return { label: "Recalling memory" };
    case "list_projects":
      return { label: "Listing projects" };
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
    case "set_phase":
      return { label: "Changing phase", detail: input?.note };
    case "diagnose":
      return { label: "Diagnosing", detail: input?.focus ?? undefined };
    case "rename_file":
      return {
        label: "Renaming",
        detail: input?.from && input?.to ? `${input.from} → ${input.to}` : undefined,
      };
    case "list_checkpoints":
      return { label: "Listing checkpoints" };
    case "restore_checkpoint":
      return { label: "Restoring checkpoint", detail: input?.reason };
    case "apply_patch":
      return {
        label: "Editing files",
        detail: input?.reason ? String(input.reason).slice(0, 90) : undefined,
      };
    case "build_website":
      return {
        label: "Writing application",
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
    return out.error
      ? `failed: ${String(out.error).slice(0, 60)}`
      : `HTTP ${out.status} · ${(Number(out.bytes ?? 0) / 1024).toFixed(1)} KB`;
  if (name === "check_site_online")
    return out.online ? `online (HTTP ${out.status})` : "not reachable";
  if (name === "browse_website" && out.title) return String(out.title).slice(0, 80);
  if (name === "build_website" && Array.isArray(out.files))
    return `${out.files.length} files written`;
  if (name === "generate_image" && out.ok)
    return `${out.model ?? "image"} · ${out.aspect ?? "16:9"}`;
  if (name === "generate_image" && out.error) return `failed: ${String(out.error).slice(0, 60)}`;
  if (typeof out.summary === "string") return out.summary.slice(0, 120);
  return undefined;
}

function addOutputFiles(
  byPath: Map<string, { path: string; bytes: number }>,
  part: AnyPart,
) {
  const out = part?.output;
  if (!out || !Array.isArray(out.files)) return;
  for (const f of out.files) {
    if (f?.path) byPath.set(f.path, { path: f.path, bytes: f.bytes ?? 0 });
  }
}

/**
 * The distinct files a run's tool outputs report, by path, latest write
 * wins. build_website returns the WHOLE file set on every call, so the
 * same path appears once per call — without dedupe the Mission Control
 * header over-counts ("6 files" for 3 real files after two builds).
 * BuildChat feeds this across ALL assistant messages: files are
 * cumulative project state (the Files panel reads the server list), so
 * the header must not reset to only the latest message's files when a
 * retry writes nothing.
 */
export function collectFiles(parts: AnyPart[]): { path: string; bytes: number }[] {
  const byPath = new Map<string, { path: string; bytes: number }>();
  for (const p of parts ?? []) {
    if (!String(p?.type ?? "").startsWith("tool-")) continue;
    addOutputFiles(byPath, p);
  }
  return [...byPath.values()];
}

/**
 * The agent's REAL task list: the newest data-tasks part across ALL
 * assistant messages, newest message first (and newest part first within
 * a message). Tasks are cumulative run state like files: the live
 * synthetic message carries the live list while a background run is
 * working, and the persisted messages carry the final list after it ends
 * — but the synthetic message is cleared on run end and the run's last
 * message is often a text-only summary or an error message with no
 * data-tasks at all. Reading only the latest message (the old normal
 * branch in BuildChat) therefore showed a stale or empty list: the
 * 2026-12-06 Max live test ended with all 5 tasks done, yet the header
 * counter read 0/5. The game/OS branch already scanned all messages;
 * this is the same scan for every mode.
 */
export function latestTasksFromMessages(
  messages: Array<{ role?: string; parts?: AnyPart[] } | null | undefined>,
): ActivityTask[] {
  for (let i = (messages ?? []).length - 1; i >= 0; i--) {
    const m = messages[i];
    if (!m || m.role !== "assistant") continue;
    const parts = (m.parts ?? []) as AnyPart[];
    for (let j = parts.length - 1; j >= 0; j--) {
      const p = parts[j];
      if (
        p?.type === "data-tasks" &&
        Array.isArray(p?.data?.tasks) &&
        p.data.tasks.length > 0
      ) {
        return p.data.tasks as ActivityTask[];
      }
    }
  }
  return [];
}

/** Build the activity model for one assistant message from its real parts. */
export function collectActivity(parts: AnyPart[], streaming: boolean): Activity {
  const steps: ActivityStep[] = [];
  const byId = new Map<string, number>();
  const fileMap = new Map<string, { path: string; bytes: number }>();
  const screenshots: string[] = [];
  let searches = 0;
  const timelineEntries: string[] = [];
  const diffMap = new Map<string, ActivityDiff>();
  const skills: ActivitySkill[] = [];
  const seenSkills = new Set<string>();
  const images: ActivityImage[] = [];
  let tasks: ActivityTask[] = [];
  let checkpoint: Activity["checkpoint"] = null;
  let currentPhase: Activity["phase"] = null;
  const phases: Activity["phases"] = [];
  let firstTs = 0;
  let lastTs = 0;

  for (const p of parts ?? []) {
    const type: string = p?.type ?? "";

    if (type === "data-tasks" && Array.isArray(p.data?.tasks)) {
      tasks = p.data.tasks;
      continue;
    }

    // Background-run timeline lines: the run's real stages, streamed as
    // text because the drain has no tool parts to send. Counted
    // separately (see the Activity type) so the step counter reflects
    // them; never turned into steps, or the timeline rows would render
    // each line twice.
    if (type === "data-timeline" && Array.isArray(p.entries)) {
      for (const entry of p.entries) {
        if (typeof entry === "string" && entry.trim()) timelineEntries.push(entry);
      }
      continue;
    }

    if (type === "data-phase" && p.data?.phase) {
      const phase = p.data as { phase: AgentPhase; note: string; ts: number };
      phases.push(phase);
      currentPhase = phase;
      continue;
    }

    if (type === "data-skill" && p.data?.id) {
      const d = p.data as ActivitySkill;
      if (!seenSkills.has(d.id)) {
        seenSkills.add(d.id);
        skills.push({
          id: d.id,
          name: d.name,
          category: d.category,
          categoryLabel: d.categoryLabel,
          teaches: d.teaches,
          midRun: d.midRun,
        });
      }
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
        parent?: string;
        phase?: AgentPhase;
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
        parent: d.parent,
        phase: d.phase,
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

    const toolName = type.replace(/^tool-/, "");
    if (toolName === "set_phase") continue;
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
      phase: TOOL_PHASE[toolName],
    });

    const out = p.output;
    if (out) {
      addOutputFiles(fileMap, p);
      if (type === "tool-web_search") searches += 1;
      if (typeof out.screenshot === "string") screenshots.push(out.screenshot);
      if (out.ok && typeof out.url === "string" && typeof out.prompt === "string") {
        images.push({
          url: out.url,
          prompt: out.prompt,
          aspect: out.aspect,
          model: out.model,
          purpose: out.purpose ?? null,
        });
      }
      if (out.checkpoint?.id) checkpoint = out.checkpoint;
      if (Array.isArray(out.diffs)) for (const d of out.diffs) if (d?.path) diffMap.set(d.path, d);
      if (type === "tool-update_tasks" && Array.isArray(p.input?.tasks) && !tasks.length)
        tasks = p.input.tasks;
    }
  }

  const running = streaming && (steps.length > 0 || currentPhase !== null);
  return {
    steps,
    timelineEntries,
    diffs: [...diffMap.values()],
    tasks,
    skills,
    images,
    running,
    files: [...fileMap.values()],
    searches,
    screenshots,
    checkpoint,
    seconds: firstTs && lastTs > firstTs ? Math.round((lastTs - firstTs) / 1000) : 0,
    phase: currentPhase,
    phases,
  };
}

function nodeStatus(node: TreeNode): ActivityStep["status"] {
  if (
    node.step.status === "running" ||
    node.children.some((child) => nodeStatus(child) === "running")
  )
    return "running";
  if (node.step.status === "error" || node.children.some((child) => nodeStatus(child) === "error"))
    return "error";
  return "done";
}

function countNodes(node: TreeNode): number {
  return 1 + node.children.reduce((sum, child) => sum + countNodes(child), 0);
}

export function buildTree(steps: ActivityStep[]): PhaseGroup[] {
  const nodes = new Map<string, TreeNode>();
  const roots: TreeNode[] = [];
  for (const step of steps) {
    const node = { step, children: [] };
    nodes.set(step.key, node);
    roots.push(node);
  }
  const topLevel: TreeNode[] = [];
  for (const node of roots) {
    const parent = node.step.parent ? nodes.get(`step:${node.step.parent}`) : undefined;
    if (parent) parent.children.push(node);
    else topLevel.push(node);
  }
  const groups = new Map<AgentPhase | "other", PhaseGroup>();
  for (const node of topLevel) {
    const phase = node.step.phase ?? "other";
    const group = groups.get(phase) ?? {
      phase,
      label: phase === "other" ? "Other" : PHASE_LABEL[phase],
      nodes: [],
      status: "done",
      count: 0,
    };
    group.nodes.push(node);
    group.count += countNodes(node);
    group.status =
      group.status === "running" || nodeStatus(node) === "running"
        ? "running"
        : group.status === "error" || nodeStatus(node) === "error"
          ? "error"
          : "done";
    groups.set(phase, group);
  }
  return [...groups.values()];
}

export function summaryLine(a: Activity): string {
  const bits: string[] = [];
  if (a.files.length) bits.push(`Built ${a.files.length} file${a.files.length === 1 ? "" : "s"}`);
  if (a.searches) bits.push(`${a.searches} search${a.searches === 1 ? "" : "es"}`);
  if (a.screenshots.length)
    bits.push(`${a.screenshots.length} page${a.screenshots.length === 1 ? "" : "s"} opened`);
  if (a.images?.length)
    bits.push(`${a.images.length} image${a.images.length === 1 ? "" : "s"} generated`);
  bits.push(`${a.steps.length} step${a.steps.length === 1 ? "" : "s"}`);
  if (a.checkpoint?.seconds) bits.push(`${a.checkpoint.seconds}s`);
  else if (a.seconds) bits.push(`${a.seconds}s`);
  return bits.join(" · ");
}

/**
 * Verification re-runs that clear a stale error step — 2026-12-06 Max live
 * test (workspace e06d3b00): the run finished cleanly (all tasks closed,
 * final checks 0 errors, preview verified) yet Mission Control said
 * "Finished with issues" at 35/36 steps. The cause: verify_preview emits
 * one data-step per call with a timestamped id (`verify-audit-<ts>`), and
 * run_checks does the same (`checks-<ts>`). The first audit found one
 * issue (form #1: no action, no submit handler) so its step is status
 * "error"; the agent fixed it and re-verified clean, which emits a NEW
 * step with status "done". collectActivity keeps both (it merges only on
 * identical ids), so the stale "error" step poisoned the verdict forever —
 * and activityStepTotals counts only status "done", so the count could
 * never reach N/N either.
 *
 * A verification step is RESOLVED when the same check is re-run later in
 * the run and passes: the final state of that check is clean, so the
 * earlier failure is a transient finding, not an open issue. Only the
 * checks whose semantics are "re-run the whole check" resolve this way.
 * Tool steps never resolve: a failed tool call has no retry link (each
 * invocation gets its own id), so it stays an open issue by design — a
 * run with a genuinely failed tool call must still show "with issues".
 * Likewise a check that failed and was never re-run, or failed again on
 * its last run, stays unresolved.
 */
const VERIFICATION_STEP_FAMILIES = new Set([
  "checks", // run_checks — checks every project file, per call
  "verify-render", // verify_preview — preview has real content
  "verify-audit", // verify_preview — forms/links audit of the whole page
  "verify-live", // verify_preview — the published live page loads
  "preview", // ensureLivePreview — the live dev preview server, per write
]);

/**
 * The verification family of a data-step, or null when the step is not a
 * re-runnable verification round. The family is the step id with its
 * trailing per-call timestamp stripped (`verify-audit-<ts>` →
 * "verify-audit"); ids that do not end in a timestamp — uuid-keyed steps
 * such as `img-<uuid>` or `cmd-<uuid>` — have no family.
 *
 * One exception: the live-preview step is keyed by the write's random run
 * id (`<runId>-preview`, build-chat.ts ensureLivePreview), not by a
 * timestamp — but it is the same re-runnable check every time (is the
 * live preview up?), so a later "Live preview ready" proves the same
 * condition an earlier "Live preview unavailable" failed. The stable
 * "-preview" suffix is its family identity (2026-12-06 Max live test:
 * the preview timed out once, then recovered, yet still counted as an
 * issue because no later step could resolve it).
 */
export function verificationFamily(step: ActivityStep): string | null {
  if (step.kind !== "step") return null;
  const id = step.key.replace(/^step:/, "");
  if (id.endsWith("-preview")) return VERIFICATION_STEP_FAMILIES.has("preview") ? "preview" : null;
  const family = id.replace(/-\d+$/, "");
  if (!family || family === id) return null;
  return VERIFICATION_STEP_FAMILIES.has(family) ? family : null;
}

/**
 * The error steps no later successful re-run of the same check has
 * superseded. Scanned from the end: a family becomes resolved the moment
 * a "done" step in it is seen, so an error only resolves when a LATER
 * step in its family passed — a check that passed once and then failed
 * again (and was never re-passed) stays unresolved. Tool steps and
 * uuid-keyed steps have no family and are always unresolved.
 */
export function unresolvedErrorSteps(steps: ActivityStep[]): ActivityStep[] {
  const resolved = new Set<string>();
  const out: ActivityStep[] = [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    const family = verificationFamily(step);
    if (family && step.status === "done") resolved.add(family);
    if (step.status === "error" && !(family && resolved.has(family))) out.push(step);
  }
  return out.reverse();
}

/** Whether the run has any error no later re-verification has cleared. */
export function hasUnresolvedErrors(steps: ActivityStep[]): boolean {
  return unresolvedErrorSteps(steps).length > 0;
}

/**
 * Step counts for surfaces that show "N/M steps" for a run. A background
 * run streams its stages as data-timeline TEXT, not tool parts, so
 * `steps` stays empty for the whole run while the timeline grows — the
 * chat footer already counts timeline entries (2026-12-05 fix), but
 * Mission Control read only `steps` and showed "0/0 steps — No steps
 * yet" for a 126-stage run. Each timeline line is a completed stage, so
 * it counts as done here; the same totals drive the progress percent.
 */
export function activityStepTotals(a: Activity): { done: number; total: number } {
  const timeline = a.timelineEntries?.length ?? 0;
  const unresolved = unresolvedErrorSteps(a.steps);
  // A verification error superseded by a later clean re-run counts as
  // done: the check's final state is clean, so the run's step count can
  // reach N/N. Anything still unresolved stays out of the done count.
  const doneSteps = a.steps.filter(
    (s) => s.status === "done" || (s.status === "error" && !unresolved.includes(s)),
  ).length;
  return {
    done: doneSteps + timeline,
    total: a.steps.length + timeline,
  };
}
