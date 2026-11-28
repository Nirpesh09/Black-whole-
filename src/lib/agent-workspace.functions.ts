import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Json } from "@/integrations/supabase/types";

/**
 * Throws "Agent not found" unless the agent row belongs to the caller.
 * The old inserts took a client-supplied agentId and never checked it,
 * so one user could plant memory rows on another user's agent (RLS
 * scopes reads by user_id, so this was cross-user pollution, not
 * theft — still fixed: inserts must prove ownership first).
 */
async function assertOwnAgent(
  supabase: SupabaseClient<Database>,
  agentId: string,
  userId: string,
): Promise<void> {
  const { data: agent } = await supabase
    .from("agents")
    .select("id")
    .eq("id", agentId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!agent) throw new Error("Agent not found");
}

/* =========================================================================
 * FILES TAB — real workspace inventory
 * =======================================================================*/

// "entities" folder → the agent's real Supabase tables (with live row counts).
export const listWorkspaceEntities = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const tables = [
      "projects",
      "agent_threads",
      "agent_messages",
      "agent_automations",
      "agent_generated_sites",
      "agent_memory",
      "agent_action_log",
    ] as const;

    const out: { name: string; rows: number }[] = [];
    for (const t of tables) {
      let q = supabase.from(t).select("id", { count: "exact", head: true });
      // agent_action_log / agent_* rows are user-scoped; projects too.
      q = q.eq("user_id", userId);
      const { count } = await q;
      out.push({ name: t, rows: count ?? 0 });
    }
    return out;
  });

// "functions" folder → the agent's real backend functions & tool executors.
// These are actual files/endpoints that exist in the codebase.
export const listWorkspaceFunctions = createServerFn({ method: "GET" }).handler(
  async () => {
    return [
      { name: "agent-chat", kind: "route", detail: "src/routes/api/agent-chat.ts" },
      { name: "web_search", kind: "tool", detail: "Tavily live web search" },
      { name: "check_site_online", kind: "tool", detail: "HTTP uptime check" },
      { name: "generate_website", kind: "tool", detail: "AI site generation" },
      { name: "query_project_data", kind: "tool", detail: "Project inspection" },
      { name: "create_automation", kind: "tool", detail: "Create scheduled task" },
      { name: "run_automation", kind: "tool", detail: "Run automation now" },
      { name: "create-checkout", kind: "edge", detail: "supabase/functions/create-checkout" },
      { name: "stripe-webhook", kind: "edge", detail: "supabase/functions/stripe-webhook" },
    ];
  },
);

// ".agents" folder → the agent's real config as reference files, plus any
// reference files the user uploaded for this agent (stored in agent_memory
// with memory_type "reference_file", content "FILE: <name>\n<body>").
export const listWorkspaceDotAgents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: agent } = await supabase
      .from("agents")
      .select("name, description, instructions, personality, reasoning_level, enabled_skills")
      .eq("id", data.agentId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!agent) return [];
    const { data: uploads } = await supabase
      .from("agent_memory")
      .select("content, created_at")
      .eq("agent_id", data.agentId)
      .eq("user_id", userId)
      .eq("memory_type", "reference_file")
      .order("created_at", { ascending: false })
      .limit(50);
    const uploaded = (uploads ?? []).map((u) => {
      const raw = String(u.content ?? "");
      const nl = raw.indexOf("\n");
      const name =
        raw.startsWith("FILE: ") && nl > 6 ? raw.slice(6, nl).trim() : "reference.txt";
      const body = nl >= 0 ? raw.slice(nl + 1) : raw;
      return { name, detail: body.slice(0, 120) || "(empty)" };
    });
    return [
      { name: "instructions.md", detail: (agent.instructions ?? "").slice(0, 120) || "(empty)" },
      { name: "persona.json", detail: `${agent.personality ?? "professional"} · ${agent.reasoning_level ?? "advanced"}` },
      { name: "skills.json", detail: (agent.enabled_skills ?? []).join(", ") || "(none)" },
      ...uploaded,
    ];
  });

// "Add New" on the Files page → store a real reference file for the agent.
export const addReferenceFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string; name: string; content: string }) =>
    z
      .object({
        agentId: z.string().uuid(),
        name: z.string().min(1).max(120),
        content: z.string().min(1).max(20_000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnAgent(supabase, data.agentId, userId);
    const name = data.name.trim().replace(/[\r\n]/g, " ");
    const { data: row, error } = await supabase
      .from("agent_memory")
      .insert({
        agent_id: data.agentId,
        user_id: userId,
        kind: "note",
        memory_type: "reference_file",
        content: `FILE: ${name}\n${data.content}`,
        importance: 3,
      })
      .select("id, created_at")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

/* =========================================================================
 * MEMORY TAB — saved facts + daily sessions
 * =======================================================================*/

export const listSavedFacts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows } = await supabase
      .from("agent_memory")
      .select("id, content, memory_type, created_at")
      .eq("agent_id", data.agentId)
      .eq("user_id", userId)
      .in("memory_type", ["preference", "learned_pattern"])
      .order("created_at", { ascending: false })
      .limit(100);
    return rows ?? [];
  });

export const addSavedFact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string; content: string }) =>
    z
      .object({ agentId: z.string().uuid(), content: z.string().min(1).max(500) })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnAgent(supabase, data.agentId, userId);
    const { data: row, error } = await supabase
      .from("agent_memory")
      .insert({
        agent_id: data.agentId,
        user_id: userId,
        kind: "note",
        memory_type: "preference",
        content: data.content.trim(),
        importance: 3,
      })
      .select("id, content, memory_type, created_at")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteSavedFact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { factId: string }) =>
    z.object({ factId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("agent_memory")
      .delete()
      .eq("id", data.factId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Real conversation activity by day (for the calendar dots).
export const getSessionActivity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows } = await supabase
      .from("agent_messages")
      .select("created_at, role")
      .eq("agent_id", data.agentId)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(2000);

    const byDay: Record<string, number> = {};
    for (const r of rows ?? []) {
      if (!r.created_at) continue;
      const day = new Date(r.created_at).toISOString().slice(0, 10);
      byDay[day] = (byDay[day] ?? 0) + 1;
    }
    return Object.entries(byDay).map(([date, count]) => ({ date, count }));
  });

// Real summary of one day's conversations.
export const getDaySummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string; date: string }) =>
    z
      .object({
        agentId: z.string().uuid(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const start = `${data.date}T00:00:00.000Z`;
    const end = `${data.date}T23:59:59.999Z`;
    const { data: rows } = await supabase
      .from("agent_messages")
      .select("role, content, intent_classification, created_at, thread_id")
      .eq("agent_id", data.agentId)
      .eq("user_id", userId)
      .gte("created_at", start)
      .lte("created_at", end)
      .order("created_at", { ascending: true })
      .limit(200);

    const list = rows ?? [];
    const userMsgs = list.filter((r) => r.role === "user");
    const threads = new Set(list.map((r) => r.thread_id).filter(Boolean));
    const intents: Record<string, number> = {};
    for (const r of list) {
      if (r.intent_classification) {
        intents[r.intent_classification] = (intents[r.intent_classification] ?? 0) + 1;
      }
    }
    return {
      date: data.date,
      totalMessages: list.length,
      conversations: threads.size,
      intents,
      prompts: userMsgs
        .map((r) => (r.content ?? "").replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .slice(0, 12),
    };
  });

/* =========================================================================
 * SKILLS TAB — enable/disable capability packs
 * =======================================================================*/

export const getEnabledSkills = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: agent } = await supabase
      .from("agents")
      .select("enabled_skills")
      .eq("id", data.agentId)
      .eq("user_id", userId)
      .maybeSingle();
    return { enabled: agent?.enabled_skills ?? [] };
  });

export const setSkillEnabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string; skill: string; enabled: boolean }) =>
    z
      .object({
        agentId: z.string().uuid(),
        skill: z.enum([
          "web_search",
          "generate_app",
          "backend_functions",
          "data_analysis",
        ]),
        enabled: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: agent } = await supabase
      .from("agents")
      .select("enabled_skills")
      .eq("id", data.agentId)
      .eq("user_id", userId)
      .maybeSingle();
    const current = new Set(agent?.enabled_skills ?? []);
    if (data.enabled) current.add(data.skill);
    else current.delete(data.skill);
    const next = Array.from(current);
    const { error } = await supabase
      .from("agents")
      .update({ enabled_skills: next, updated_at: new Date().toISOString() })
      .eq("id", data.agentId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { enabled: next };
  });

/* =========================================================================
 * EXPANDED SETTINGS (jsonb) — model/voice/appearance/channels/sharing
 * =======================================================================*/

export const getAgentSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: agent } = await supabase
      .from("agents")
      .select("settings")
      .eq("id", data.agentId)
      .eq("user_id", userId)
      .maybeSingle();
    return (agent?.settings ?? {}) as Json;
  });

export const updateAgentSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string; patch: Record<string, unknown> }) =>
    z
      .object({ agentId: z.string().uuid(), patch: z.record(z.string(), z.any()) })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: agent } = await supabase
      .from("agents")
      .select("settings")
      .eq("id", data.agentId)
      .eq("user_id", userId)
      .maybeSingle();
    const merged = {
      ...((agent?.settings as Record<string, unknown>) ?? {}),
      ...data.patch,
    };
    const { error } = await supabase
      .from("agents")
      .update({ settings: merged as Json, updated_at: new Date().toISOString() })
      .eq("id", data.agentId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return merged as Json;
  });

/* =========================================================================
 * SECURITY TAB — real API access log
 * =======================================================================*/

export const getActionLog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows } = await supabase
      .from("agent_action_log")
      .select("id, tool_name, success, error_message, executed_at")
      .eq("agent_id", data.agentId)
      .eq("user_id", userId)
      .order("executed_at", { ascending: false })
      .limit(50);
    return rows ?? [];
  });

/** Get the user's permanent AI instructions (how they want the AI to behave). */
export const getAiInstructions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = (context as { userId: string }).userId;
    const { data, error } = await supabaseAdmin
      .from("user_ai_instructions")
      .select("instructions")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error("Could not load instructions.");
    return { instructions: data?.instructions ?? "" };
  });

/** Save the user's permanent AI instructions. */
export const saveAiInstructions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ instructions: z.string().max(5000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = (context as { userId: string }).userId;
    const { error } = await supabaseAdmin.from("user_ai_instructions").upsert(
      { user_id: userId, instructions: data.instructions, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
    if (error) throw new Error("Could not save instructions. Please try again.");
    return { ok: true as const };
  });

const scopedInstructionsSchema = z.object({
  agent: z.enum(["normal", "game"]),
  instructions: z.string().max(5000),
});

export const getBuilderInstructions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (process.env.BUILDER_SCOPED_INSTRUCTIONS !== "1") return { enabled: false, normal: "", game: "", gameAllowed: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("user_ai_instructions")
      .select("normal_instructions, game_instructions").eq("user_id", context.userId).maybeSingle();
    if (error) throw new Error("Could not load builder instructions.");
    const [{ data: sub }, { data: profile }] = await Promise.all([
      supabaseAdmin.from("subscriptions").select("plan, status").eq("user_id", context.userId).maybeSingle(),
      supabaseAdmin.from("profiles").select("plan").eq("id", context.userId).maybeSingle(),
    ]);
    const gameAllowed = ["pro", "premium", "ultra"].includes(sub?.plan ?? "") && ["active", "trialing", "pro"].includes(sub?.status ?? "") ||
      ["pro", "premium", "ultra"].includes(profile?.plan ?? "");
    return { enabled: true, normal: data?.normal_instructions ?? "", game: gameAllowed ? data?.game_instructions ?? "" : "", gameAllowed };
  });

export const saveBuilderInstructions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => scopedInstructionsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (process.env.BUILDER_SCOPED_INSTRUCTIONS !== "1") throw new Error("Builder instructions are not configured.");
    if (data.agent === "game") {
      const [{ data: sub }, { data: profile }] = await Promise.all([
        supabaseAdmin.from("subscriptions").select("plan, status").eq("user_id", context.userId).maybeSingle(),
        supabaseAdmin.from("profiles").select("plan").eq("id", context.userId).maybeSingle(),
      ]);
      if (!((["pro", "premium", "ultra"].includes(sub?.plan ?? "") && ["active", "trialing", "pro"].includes(sub?.status ?? "")) ||
        ["pro", "premium", "ultra"].includes(profile?.plan ?? ""))) throw new Error("Game instructions require a game-building plan.");
    }
    const { error } = await supabaseAdmin.from("user_ai_instructions").upsert(
      { user_id: context.userId, ...(data.agent === "normal" ? { normal_instructions: data.instructions } : { game_instructions: data.instructions }), updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
    if (error) throw new Error("Could not save instructions.");
    return { ok: true as const };
  });
