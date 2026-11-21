// Service-role DB helpers for background agent runs.
// The agent_runs table is written by the server-side drain loop (which keeps
// running after the client disconnects) and read by the client's poll loop.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let _db: SupabaseClient | null = null;

/** Service-role client. Bypasses RLS; never expose to the browser. */
export function agentRunsDb(): SupabaseClient {
  if (_db) return _db;
  // Follow the env: same project as the admin client, so the service key and
  // the URL always belong together.
  const url = process.env.SUPABASE_URL;
  // BW_ first: Lovable injects its own managed SUPABASE_SERVICE_ROLE_KEY, which
  // points at the wrong (paused) project — the verified BW_ secret must win.
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.BW_SERVICE_ROLE_KEY);
  if (!url || !key) {
    throw new Error("agent-runs: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured");
  }
  _db = createClient(url, key);
  return _db;
}

export type AgentRunStatus = "running" | "completed" | "failed" | "stopped";

export type AgentRun = {
  id: string;
  project_id: string;
  user_id: string;
  prompt: string;
  model: string | null;
  /** Route class that served the run (ask|edit|build|deep|game) — never a model name. */
  route_class: string | null;
  status: AgentRunStatus;
  current_step: string | null;
  timeline: string[];
  progress: Record<string, unknown>;
  result_summary: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
};

export type AgentRunPatch = Partial<
  Pick<
    AgentRun,
    | "status"
    | "current_step"
    | "timeline"
    | "progress"
    | "result_summary"
    | "error"
    | "completed_at"
    | "route_class"
  >
>;

const STALE_AFTER_MS = 24 * 60 * 60 * 1000; // 24h: a paused run (drain killed by a platform timeout, tab backgrounded on a phone) must stay resumable all day. Only a run silent for a full day is abandoned. (Was 20 minutes: that permanently failed paused runs the user still intended to resume — the "paused, never resumes, then failed try again" bug.)
const ACTIVE_AFTER_MS = 5 * 60 * 1000; // "active" = updated within 5m
// Note: a run that stopped heartbeating is usually just PAUSED (tab closed,
// request cut) — not dead. The drain lease (progress.drainClaimedAt, 90s)
// decides whether a fresh drain may resume it; this sweeper only cleans up
// runs abandoned for a full day.

export async function createAgentRun(input: {
  projectId: string;
  userId: string;
  prompt: string;
  model?: string | null;
  serverWorker?: boolean;
  id?: string;
}): Promise<AgentRun> {
  const { data, error } = await agentRunsDb()
    .from("agent_runs")
    .insert({
      ...(input.id && { id: input.id }),
      project_id: input.projectId,
      user_id: input.userId,
      prompt: input.prompt.slice(0, 2000),
      model: input.model ?? null,
      status: "running",
      current_step: "Starting…",
      timeline: ["▶ Agent started — working in background"],
      ...(input.id && { progress: { turnHistory: true } }),
      ...(input.serverWorker && {
        progress: { executor: "server", ...(input.id && { turnHistory: true }) },
        current_step: "Preparing job",
        timeline: [],
      }),
    })
    .select()
    .single();
  if (error) throw new Error(`createAgentRun: ${error.message}`);
  return data as AgentRun;
}

export async function updateAgentRun(id: string, patch: AgentRunPatch): Promise<void> {
  const { error } = await agentRunsDb()
    .from("agent_runs")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(`updateAgentRun: ${error.message}`);
}

export async function updateRunningAgentRun(
  id: string,
  patch: AgentRunPatch,
  guard?: { drainId?: string; updatedAt?: string },
): Promise<boolean> {
  const query = agentRunsDb()
    .from("agent_runs")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "running");
  if (guard?.drainId) query.eq("progress->>drainId", guard.drainId);
  if (guard?.updatedAt) query.eq("updated_at", guard.updatedAt);
  const { data, error } = await query.select("id").maybeSingle();
  if (error) throw new Error(`updateRunningAgentRun: ${error.message}`);
  return !!data;
}

export async function getAgentRun(id: string): Promise<AgentRun | null> {
  const { data, error } = await agentRunsDb().from("agent_runs").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`getAgentRun: ${error.message}`);
  return (data as AgentRun | null) ?? null;
}

/** The currently-live run for a project, if the server updated it recently. */
export async function getActiveRun(projectId: string, userId: string): Promise<AgentRun | null> {
  const since = new Date(Date.now() - ACTIVE_AFTER_MS).toISOString();
  const { data, error } = await agentRunsDb()
    .from("agent_runs")
    .select("*")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .eq("status", "running")
    .gte("updated_at", since)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`getActiveRun: ${error.message}`);
  return (data as AgentRun | null) ?? null;
}

export async function listProjectRuns(
  projectId: string,
  userId: string,
  limit = 10,
): Promise<AgentRun[]> {
  const { data, error } = await agentRunsDb()
    .from("agent_runs")
    .select("*")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`listProjectRuns: ${error.message}`);
  return (data as AgentRun[]) ?? [];
}

type ProgressTaskLike = { title?: unknown; status?: unknown };

/**
 * Done + left summary from a run's recorded progress (task list + files
 * touched). Pure observation — no model text, so a stopped or failed run can
 * report honestly what got done and what is still open instead of only an
 * error line.
 */
export function formatProgressSummary(progress: Record<string, unknown>): string {
  const tasks = (Array.isArray(progress.tasks) ? progress.tasks : []) as ProgressTaskLike[];
  const title = (t: ProgressTaskLike) =>
    typeof t.title === "string" && t.title ? t.title : "task";
  const done = tasks.filter((t) => t.status === "done");
  const open = tasks.filter((t) => t.status === "pending" || t.status === "running");
  const failed = tasks.filter((t) => t.status === "failed");
  const skipped = tasks.filter((t) => t.status === "skipped");
  const files = (Array.isArray(progress.filesTouched) ? progress.filesTouched : []).filter(
    (f): f is string => typeof f === "string",
  );
  const bits: string[] = [];
  if (done.length) bits.push(`Done (${done.length}): ${done.map(title).join("; ")}`);
  if (failed.length) bits.push(`Failed (${failed.length}): ${failed.map(title).join("; ")}`);
  if (skipped.length) bits.push(`Skipped (${skipped.length}): ${skipped.map(title).join("; ")}`);
  if (open.length) bits.push(`Left (${open.length}): ${open.map(title).join("; ")}`);
  if (!tasks.length) bits.push("No task list was recorded yet.");
  if (files.length) bits.push(`Files touched (${files.length}): ${files.slice(0, 20).join(", ")}`);
  return bits.join(" ");
}

/**
 * Full final summary from a trimmed data-summary payload (the completed-run
 * record): files changed with names, tasks done, commands, verification and
 * preview state. All fields are server-observed, never model claims.
 */
export function formatFinalSummary(s: Record<string, unknown>): string {
  const tasks = (Array.isArray(s.tasks) ? s.tasks : []) as ProgressTaskLike[];
  const title = (t: ProgressTaskLike) =>
    typeof t.title === "string" && t.title ? t.title : "task";
  const done = tasks.filter((t) => t.status === "done").length;
  const filesChanged = (Array.isArray(s.filesChanged) ? s.filesChanged : []) as Array<{
    path?: unknown;
  }>;
  const bits: string[] = [];
  bits.push(
    `Built: ${Number(s.added ?? 0)} added, ${Number(s.modified ?? 0)} modified, ${Number(s.removed ?? 0)} removed across ${filesChanged.length} files`,
  );
  if (filesChanged.length) {
    bits.push(
      `Files: ${filesChanged
        .slice(0, 20)
        .map((f) => (typeof f.path === "string" ? f.path : "file"))
        .join(", ")}`,
    );
  }
  if (tasks.length) bits.push(`Tasks: ${done} of ${tasks.length} done`);
  bits.push(
    `Commands: ${Number(s.commandsRun ?? 0)} run, ${Number(s.commandsSucceeded ?? 0)} ok, ${Number(s.commandsFailed ?? 0)} failed`,
  );
  if (typeof s.checksSummary === "string" && s.checksSummary) {
    bits.push(`Verification: ${s.checksSummary}`);
  }
  const preview = s.preview as { ready?: unknown; url?: unknown } | null;
  if (preview) {
    bits.push(
      preview.ready
        ? `Preview: live${typeof preview.url === "string" && preview.url ? ` (${preview.url})` : ""}`
        : "Preview: not proven live",
    );
  }
  return bits.join(" ");
}

/** Mark runs abandoned long ago as failed. Returns the count. */
export async function markStaleRunsFailed(): Promise<number> {
  const cutoff = new Date(Date.now() - STALE_AFTER_MS).toISOString();
  const { data, error } = await agentRunsDb()
    .from("agent_runs")
    .update({
      status: "failed",
      error: "The run stopped responding. Please try again.",
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("status", "running")
    .lt("updated_at", cutoff)
    .select("id");
  if (error) throw new Error(`markStaleRunsFailed: ${error.message}`);
  // A swept run failed: refund any credit reservation it still holds
  // (best-effort; the refund itself is idempotent).
  const { refundRunCredits } = await import("@/lib/credits.server");
  for (const row of (data ?? []) as Array<{ id: string }>) {
    await refundRunCredits(row.id).catch(() => null);
  }
  return (data ?? []).length;
}
