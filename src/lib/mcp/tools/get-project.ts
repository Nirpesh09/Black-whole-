import { createClient } from "@supabase/supabase-js";
import { configuredSupabasePair } from "@/lib/supabase-endpoint.server";
import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { assertProjectAccess } from "../project-files";

function supabaseForUser(ctx: ToolContext) {
  const { url, key } = configuredSupabasePair();
  return createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export default defineTool({
  name: "get_project",
  title: "Get project",
  description: "Fetch a single Black Whole project owned by the signed-in user, including its generated HTML.",
  inputSchema: {
    id: z.string().describe("The project id (UUID)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ id }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    try {
      await assertProjectAccess(ctx, id, false);
    } catch {
      return { content: [{ type: "text", text: "Project not found" }], isError: true };
    }
    const { data, error } = await supabaseForUser(ctx)
      .from("projects")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    if (!data) return { content: [{ type: "text", text: "Project not found" }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data) }],
      structuredContent: { project: data },
    };
  },
});
