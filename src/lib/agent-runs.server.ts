// Service-role DB helpers for background agent runs.
// The agent_runs table is written by the server-side drain loop (which keeps
// running after the client disconnects) and read by the client's poll loop.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let _db: SupabaseClient | null = null;

/** Service-role client. Bypasses RLS; never expose to the browser. */
export function agentRunsDb(): SupabaseClient {
  if (_db) return _db;
  const url = process.env.SUPABASE_URL;
  const key = (process.env.BW_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY);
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

const STALE_AFTER_MS = 20 * 60 * 1000; // a live drain heartbeats constantly; 20 silent minutes = dead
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
}): Promise<AgentRun> {
  const { data, error } = await agentRunsDb()
    .from("agent_runs")
    .insert({
      project_id: input.projectId,
      user_id: input.userId,
      prompt: input.prompt.slice(0, 2000),
      model: input.model ?? null,
      status: "running",
      current_step: "Starting…",
      timeline: ["▶ Agent started — working in background"],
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
