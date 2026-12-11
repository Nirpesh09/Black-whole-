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
  name: "update_project",
  title: "Update project",
  description:
    "Update fields on a Black Whole project owned by the signed-in user (name, prompt, status, or published flag).",
  inputSchema: {
    id: z.string().describe("The project id (UUID) to update."),
    name: z.string().trim().optional().describe("New project name."),
    prompt: z.string().optional().describe("New project prompt/description."),
    status: z.string().optional().describe("New project status."),
    published: z.boolean().optional().describe("Whether the project is published."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ id, name, prompt, status, published }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    try {
      // Owner or editor-collaborator only (audit 3.1) — the old tool
      // updated by id alone, relying on RLS only.
      await assertProjectAccess(ctx, id, true);
    } catch {
      return { content: [{ type: "text", text: "Project not found or not owned by you" }], isError: true };
    }
    const patch: Database["public"]["Tables"]["projects"]["Update"] = {};
    if (name !== undefined) patch.name = name;
    if (prompt !== undefined) patch.prompt = prompt;
    if (status !== undefined) patch.status = status;
    if (published !== undefined) patch.published = published;
    if (Object.keys(patch).length === 0)
      return { content: [{ type: "text", text: "No fields to update" }], isError: true };
    const { data, error } = await supabaseForUser(ctx)
      .from("projects")
      .update(patch)
      .eq("id", id)
      .select()
      .maybeSingle();
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    if (!data)
      return { content: [{ type: "text", text: "Project not found or not owned by you" }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data) }],
      structuredContent: { project: data },
    };
  },
});
