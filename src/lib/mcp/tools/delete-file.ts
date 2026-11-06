import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { deleteFile } from "../project-files";

export default defineTool({
  name: "delete_file",
  title: "Delete a project file",
  description: "Remove one file from a Black Whole project by path.",
  inputSchema: {
    projectId: z.string().describe("The project id (UUID)."),
    path: z.string().describe("File path to delete."),
  },
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ projectId, path }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    try {
      const { deleted } = await deleteFile(ctx, projectId, path);
      return {
        content: [
          {
            type: "text",
            text: deleted ? `Deleted ${path}.` : `No file at ${path}.`,
          },
        ],
        structuredContent: { deleted },
        ...(deleted ? {} : { isError: true }),
      };
    } catch (e) {
      return {
        content: [{ type: "text", text: e instanceof Error ? e.message : "Failed" }],
        isError: true,
      };
    }
  },
});
