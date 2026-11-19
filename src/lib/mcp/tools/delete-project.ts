import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../project-files";

export default defineTool({
  name: "delete_project",
  title: "Delete project",
  description:
    "Permanently delete a Black Whole project owned by the signed-in user. This cannot be undone.",
  inputSchema: {
    id: z.string().describe("The project id (UUID) to delete."),
  },
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ id }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const userId = ctx.getUserId();
    if (!userId)
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const { error } = await supabaseForUser(ctx)
      .from("projects")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: `Deleted project ${id}.` }],
      structuredContent: { ok: true, id },
    };
  },
});
