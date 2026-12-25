import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

// The external database uses agent_runs exclusively for project builds.
type AutomationRow = {
  id: string;
  user_id: string;
  agent_id: string;
  automation_id: string | null;
  status: "completed" | "failed";
  summary: string;
  output: string;
  duration_ms: number;
  created_at: string;
};
type HistorySchema = {
  public: {
    Tables: {
      agent_automation_history: {
        Row: AutomationRow;
        Insert: Omit<AutomationRow,"id"|"created_at"|"automation_id"> & {automation_id: string};
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
};
function historyTable(client: unknown) {
  return (client as SupabaseClient<HistorySchema>).from("agent_automation_history");
}

/** Run a single automation with real AI, persist the run, and capture any new memory. */
export const runAutomationAI = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { automationId: string }) =>
    z.object({ automationId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await (await import("@/lib/moderation.server")).assertAccountActive(userId);

    const { data: automation } = await supabase
      .from("agent_automations")
      .select("id, agent_id, name, type")
      .eq("id", data.automationId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!automation) throw new Error("Automation not found");

    const { data: agent } = await supabase
      .from("agents")
      .select("id, name, instructions")
      .eq("id", automation.agent_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!agent) throw new Error("Agent not found");

    const { data: memory } = await supabase
      .from("agent_memory")
      .select("kind, content")
      .eq("agent_id", agent.id)
      .eq("user_id", userId)
      .order("importance", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(8);

    const started = Date.now();
    const { runAgentAI } = await import("./warp-agent.server");

    let result;
    let status: AutomationRow["status"] = "completed";
    try {
      result = await runAgentAI({
        agentName: agent.name,
        instructions: agent.instructions,
        automationName: automation.name,
        automationType: automation.type,
        memory: memory ?? [],
      });
    } catch (err) {
      status = "failed";
      result = {
        summary: `Run failed: ${err instanceof Error ? err.message : "unknown error"}`.slice(0, 200),
        output: "The agent could not complete this run. It will retry on the next trigger.",
        memory: null,
      };
    }
    const duration = Date.now() - started;

    // The insert trigger rechecks ownership and records run_count and last_run atomically.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: saved, error: saveError } = await historyTable(supabaseAdmin).insert({
      agent_id: agent.id,
      user_id: userId,
      automation_id: automation.id,
      summary: result.summary,
      output: result.output,
      duration_ms: duration,
      status,
    }).select("created_at").single();
    if (saveError || !saved) throw new Error("Could not save this automation run.");

    if (result.memory) {
      await supabase.from("agent_memory").insert({
        agent_id: agent.id,
        user_id: userId,
        kind: result.memory.kind,
        content: result.memory.content,
        importance: result.memory.importance,
      });
    }

    return { ...result, status, duration, lastRun: saved.created_at };
  });

/** Fetch the agent's run history, memory, and computed metrics. */
export const getAgentActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const [{ data: runs, error: historyError }, { data: memory }] = await Promise.all([
      historyTable(supabase)
        .select("id, summary, output, status, duration_ms, automation_id, created_at")
        .eq("agent_id", data.agentId)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("agent_memory")
        .select("id, kind, content, importance, created_at")
        .eq("agent_id", data.agentId)
        .eq("user_id", userId)
        .order("importance", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    if (historyError) throw new Error("Could not load automation history.");
    const allRuns = runs ?? [];
    const completed = allRuns.filter((r) => r.status === "completed").length;
    const total = allRuns.length;
    const avgMs =
      total > 0
        ? Math.round(allRuns.reduce((s, r) => s + (r.duration_ms ?? 0), 0) / total)
        : 0;

    return {
      runs: allRuns,
      memory: memory ?? [],
      metrics: {
        totalRuns: total,
        successRate: total > 0 ? Math.round((completed / total) * 100) : 100,
        avgMs,
        memoryCount: (memory ?? []).length,
      },
    };
  });

/** Delete a stored memory entry. */
export const deleteAgentMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { memoryId: string }) =>
    z.object({ memoryId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await supabase
      .from("agent_memory")
      .delete()
      .eq("id", data.memoryId)
      .eq("user_id", userId);
    return { ok: true };
  });
