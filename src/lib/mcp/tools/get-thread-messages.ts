import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../project-files";

export default defineTool({
  name: "get_thread_messages",
  title: "Get agent thread messages",
  description:
    "Load the chat history of one of the signed-in user's Superagent threads, oldest first.",
  inputSchema: {
    threadId: z.string().describe("The thread id (UUID)."),
    limit: z
      .number()
      .int()
      .optional()
      .describe("Maximum number of messages to return (default 100, max 300)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ threadId, limit }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const userId = ctx.getUserId();
    if (!userId)
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const client = supabaseForUser(ctx);
    const { data: thread } = await client
      .from("agent_threads")
      .select("id")
      .eq("id", threadId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!thread)
      return { content: [{ type: "text", text: "Thread not found" }], isError: true };
    const take = Math.min(Math.max(limit ?? 100, 1), 300);
    const { data: rows, error } = await client
      .from("agent_messages")
      .select("id, role, content, tool_calls, created_at")
      .eq("thread_id", threadId)
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(take);
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    // Same UIMessage-ish mapping as getThreadMessages
    // (src/lib/agent-threads.functions.ts).
    const messages = (rows ?? []).map((r) => {
      const parts =
        Array.isArray(r.tool_calls) && (r.tool_calls as unknown[]).length
          ? r.tool_calls
          : [{ type: "text", text: r.content ?? "" }];
      return { id: r.id, role: r.role as string, parts };
    });
    return {
      content: [{ type: "text", text: JSON.stringify(messages) }],
      structuredContent: { threadId, messages },
    };
  },
});
