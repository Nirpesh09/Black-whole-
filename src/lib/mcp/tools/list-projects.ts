import { createClient } from "@supabase/supabase-js";
import { configuredSupabasePair } from "@/lib/supabase-endpoint.server";
import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

function supabaseForUser(ctx: ToolContext) {
  const { url, key } = configuredSupabasePair();
  return createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export default defineTool({
  name: "list_projects",
  title: "List projects",
  description: "List the signed-in user's Black Whole projects, most recently updated first.",
  inputSchema: {
    limit: z
      .number()
      .int()
      .optional()
      .describe("Maximum number of projects to return (default 25, max 100)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const userId = ctx.getUserId();
    if (!userId)
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const take = Math.min(Math.max(limit ?? 25, 1), 100);
    const { data, error } = await supabaseForUser(ctx)
      .from("projects")
      .select("id, name, slug, status, published, prompt, created_at, updated_at")
      // Explicit owner filter (audit 3.1): the old list relied on RLS
      // only, and RLS's "published projects are public" policy meant it
      // could return other users' published projects too.
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(take);
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? []) }],
      structuredContent: { projects: data ?? [] },
    };
  },
});
