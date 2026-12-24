import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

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
      .order("importance", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(8);

    const started = Date.now();
    const { runAgentAI } = await import("./warp-agent.server");

    let result;
    let status = "completed";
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

    const now = new Date().toISOString();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("agent_automations").update({ last_run: now })
      .eq("id", automation.id).eq("agent_id",agent.id).eq("user_id",userId);

    await supabase.from("agent_runs").insert({
      agent_id: agent.id,
      user_id: userId,
      automation_id: automation.id,
      summary: result.summary,
      output: result.output,
      duration_ms: duration,
      status,
    });

    if (result.memory) {
      await supabase.from("agent_memory").insert({
        agent_id: agent.id,
        user_id: userId,
        kind: result.memory.kind,
        content: result.memory.content,
        importance: result.memory.importance,
      });
    }

    return { ...result, status, duration, lastRun: now };
  });

/** Fetch the agent's run history, memory, and computed metrics. */
export const getAgentActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const [{ data: runs }, { data: memory }] = await Promise.all([
      supabase
        .from("agent_runs")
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
