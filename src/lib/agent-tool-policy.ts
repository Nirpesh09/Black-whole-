// ---------------------------------------------------------------------------
// Agent tool policy — which tools a run may call, decided by mode.
//
// Plan mode promises "no changes". A prompt cannot enforce that, so plan mode
// gets an explicit ALLOWLIST of read-only tools: a tool missing from the list
// is simply not given to the model and cannot execute. New tools are
// therefore unavailable in plan mode until someone deliberately marks them
// read-only here — the safe default.
//
// Non-build runs (questions, connections, real actions) keep their research
// and integration tools but never get the code-writing ones.
// ---------------------------------------------------------------------------

/** Tools that only observe: safe to expose while planning. */
export const PLAN_MODE_TOOLS: ReadonlySet<string> = new Set([
  // Methods and understanding
  "use_skills",
  "use_game_skill",
  "use_playbook",
  "spawn_agent",
  "review_brief",
  "propose_plan",
  "ask_clarification",
  "update_tasks",
  // Research
  "web_search",
  "check_site_online",
  "browse_website",
  "fetch_url",
  "github_read_repository",
  "take_screenshot",
  "browser_open",
  "browser_scroll",
  "browser_back",
  "browser_extract",
  // Reading the project
  "business_report",
  "list_files",
  "read_file",
  "read_sandbox_file",
  "project_map",
  "search_code",
  "find_references",
  "run_checks",
  "diagnose",
  "verify_preview",
  "list_checkpoints",
  "machine_status",
  "site_status",
  "list_projects",
  "check_database",
  "check_monitoring",
  "run_security_scan",
  "check_watcher_queue",
  // The user's own memory (not the project): users may teach or recall while planning
  "recall_memory",
  "remember",
  "learn_about_user",
  "forget_about_user",
  "reflect_on_run",
]);

/** Tools that write project code — only a real build run gets these. */
export const CODE_WRITE_TOOLS: ReadonlySet<string> = new Set([
  "build_website",
  "apply_patch",
  "write_file",
  "rename_file",
  "restore_checkpoint",
]);

/** Brief/plan tools that only make sense when code will be written. */
const BUILD_ONLY_PLANNING = new Set(["propose_plan", "review_brief"]);

export type ToolRunMode = {
  intent: "conversation" | "real_action" | "code_generation";
  planMode: boolean;
  canBuild: boolean;
};

/** Decide whether one tool is available for this run. */
export function toolAllowed(name: string, mode: ToolRunMode): boolean {
  if (mode.intent === "conversation") return false;
  if (mode.planMode) return PLAN_MODE_TOOLS.has(name);
  if (mode.canBuild) return true;
  return !CODE_WRITE_TOOLS.has(name) && !BUILD_ONLY_PLANNING.has(name);
}

/** Filter a tool set down to what this run may call. */
export function filterToolsForRun<T extends Record<string, unknown>>(tools: T, mode: ToolRunMode): Partial<T> {
  return Object.fromEntries(
    Object.entries(tools).filter(([name]) => toolAllowed(name, mode)),
  ) as Partial<T>;
}
