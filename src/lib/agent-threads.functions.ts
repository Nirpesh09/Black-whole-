import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Json } from "@/integrations/supabase/types";

/**
 * Throws "Agent not found" unless the agent row belongs to the caller —
 * createThread used to insert an agent_threads row for any
 * client-supplied agentId with no ownership check (cross-user row
 * pollution; reads are user-scoped by RLS, so the damage was pollution,
 * not theft).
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

// List all conversation threads for an agent, most-recently-updated first.
export const listThreads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows } = await supabase
      .from("agent_threads")
      .select("id, title, created_at, updated_at")
      .eq("agent_id", data.agentId)
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(100);
    return rows ?? [];
  });

// Create a new thread and return it.
export const createThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string; title?: string }) =>
    z
      .object({ agentId: z.string().uuid(), title: z.string().max(80).optional() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnAgent(supabase, data.agentId, userId);
    const { data: row, error } = await supabase
      .from("agent_threads")
      .insert({
        agent_id: data.agentId,
        user_id: userId,
        title: data.title?.trim() || "New chat",
      })
      .select("id, title, created_at, updated_at")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

// Rename a thread.
export const renameThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { threadId: string; title: string }) =>
    z
      .object({ threadId: z.string().uuid(), title: z.string().min(1).max(80) })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("agent_threads")
      .update({ title: data.title.trim(), updated_at: new Date().toISOString() })
      .eq("id", data.threadId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Delete a thread and its messages.
export const deleteThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { threadId: string }) =>
    z.object({ threadId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await supabase
      .from("agent_messages")
      .delete()
      .eq("thread_id", data.threadId)
      .eq("user_id", userId);
    const { error } = await supabase
      .from("agent_threads")
      .delete()
      .eq("id", data.threadId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Load chat history for a single thread, mapped to AI SDK UIMessage shape.
export const getThreadMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { threadId: string }) =>
    z.object({ threadId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows } = await supabase
      .from("agent_messages")
      .select("id, role, content, tool_calls, created_at")
      .eq("thread_id", data.threadId)
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(300);

    return (rows ?? []).map((r) => {
      const parts = (
        Array.isArray(r.tool_calls) && (r.tool_calls as unknown[]).length
          ? r.tool_calls
          : [{ type: "text", text: r.content ?? "" }]
      ) as Json;
      return { id: r.id, role: r.role as string, parts };
    });
  });
