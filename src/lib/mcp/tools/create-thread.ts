import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../project-files";

export default defineTool({
  name: "create_thread",
  title: "Create agent thread",
  description:
    "Create a new Superagent chat thread for the signed-in user. Send messages to it with send_thread_message and read its history with get_thread_messages.",
  inputSchema: {
    title: z.string().trim().max(80).optional().describe("Optional thread title (default 'New chat')."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ title }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const userId = ctx.getUserId();
    if (!userId)
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const client = supabaseForUser(ctx);

    // Get or create the user's single Black Whole agent (mirrors ensureAgent
    // in src/lib/agent-chat.functions.ts).
    const { data: existing } = await client
      .from("agents")
      .select("id")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    let agentId = (existing as { id: string } | null)?.id;
    if (!agentId) {
      const { data: created, error: createErr } = await client
        .from("agents")
        .insert({
          user_id: userId,
          name: "Black Whole Superagent",
          description: "Your 24/7 chat-first AI operator",
          instructions:
            "Be proactive and grounded. Build real websites when asked, search the web for current facts, and answer questions about the user's projects using their actual data.",
          status: "active",
        })
        .select("id")
        .single();
      if (createErr)
        return { content: [{ type: "text", text: createErr.message }], isError: true };
      agentId = (created as { id: string }).id;
    }

    const { data: row, error } = await client
      .from("agent_threads")
      .insert({
        agent_id: agentId,
        user_id: userId,
        title: title?.trim() || "New chat",
      })
      .select("id, title, created_at, updated_at")
      .single();
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(row) }],
      structuredContent: { thread: row },
    };
  },
});
