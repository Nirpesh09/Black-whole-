import type { AgentPhase } from "@/lib/agent-phase";
import type { MissionRunOutcome } from "@/lib/mission-run-state";
import type { ExecutionEvent } from "@/lib/execution-log";

export const OUTCOME_LABEL: Record<MissionRunOutcome, string> = {
  awaiting_approval: "Awaiting approval",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

export function missionWaitLabel(step?: string) {
  return step &&
    [
      "Sending request…",
      "Queued",
      "Preparing job",
      "Paused",
      "Reconnecting",
      "Waiting for worker",
      "Loading reply",
    ].includes(step)
    ? step
    : undefined;
}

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

export type NormalToolAction = { id: string; label: string; tool: string };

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
  return { id: event.id, label: path ? `${label} ${path}` : label, tool: event.tool };
}

export type SignalShape =
  | "eclipse"
  | "page"
  | "edit"
  | "terminal"
  | "inspect"
  | "window"
  | "branch"
  | "pause"
  | "pending"
  | "check"
  | "cross"
  | "dash";

const toolShapes: Record<string, SignalShape | undefined> = {
  read_file: "page",
  list_files: "page",
  project_map: "page",
  apply_patch: "edit",
  write_file: "edit",
  rename_file: "edit",
  build_website: "edit",
  run_command: "terminal",
  run_skill: "terminal",
  run_checks: "inspect",
  run_tests: "inspect",
  verify_preview: "inspect",
  diagnose: "inspect",
  search_code: "inspect",
  find_references: "inspect",
  web_search: "inspect",
  take_screenshot: "window",
  browse_website: "window",
};
const outcomeShapes: Record<MissionRunOutcome, SignalShape> = {
  completed: "check",
  failed: "cross",
  cancelled: "dash",
  awaiting_approval: "pause",
};

export function studioSignalShape({
  waiting,
  outcome,
  tool,
  phase,
  delegating,
}: {
  waiting?: string;
  outcome?: MissionRunOutcome | null;
  tool?: string;
  phase?: AgentPhase;
  delegating?: boolean;
}): SignalShape {
  if (waiting) return waiting === "Paused" ? "pause" : "pending";
  if (outcome) return outcomeShapes[outcome];
  if (tool) return tool.startsWith("browser_") ? "window" : (toolShapes[tool] ?? "eclipse");
  if (delegating) return "branch";
  switch (phase) {
    case "research":
    case "debug":
    case "verify":
      return "inspect";
    case "command":
      return "terminal";
    case "build":
      return "edit";
    case "deploy":
      return "window";
    default:
      return "eclipse";
  }
}

// The owner is selected in CSS from the visible chat, preview and header.
// Scrolling and switching panes never rerender the transcript.
export function observeSignalVisibility(element: HTMLElement | null) {
  if (!element || typeof IntersectionObserver === "undefined") return;
  const observer = new IntersectionObserver(
    ([entry]) => {
      element.toggleAttribute(
        "data-signal-visible",
        entry.isIntersecting && entry.intersectionRatio >= 0.6 && entry.intersectionRect.width > 0,
      );
    },
    { threshold: [0, 0.6] },
  );
  observer.observe(element);
  return () => observer.disconnect();
}
