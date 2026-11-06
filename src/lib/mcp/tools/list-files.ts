import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { loadFiles } from "../project-files";

export default defineTool({
  name: "list_files",
  title: "List project files",
  description:
    "List the files currently in a Black Whole project (paths only). Use before reading or editing so you know what already exists.",
  inputSchema: {
    projectId: z.string().describe("The project id (UUID)."),
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ projectId }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    try {
      const { fileSetId, files } = await loadFiles(ctx, projectId);
      return {
        content: [
          {
            type: "text",
            text: files.length
              ? JSON.stringify({ fileSetId, files: files.map((f) => f.path) }, null, 2)
              : "This project has no files yet. Create some with write_file.",
          },
        ],
        structuredContent: { fileSetId, paths: files.map((f) => f.path) },
      };
    } catch (e) {
      return {
        content: [{ type: "text", text: e instanceof Error ? e.message : "Failed" }],
        isError: true,
      };
    }
  },
});
