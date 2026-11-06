import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { loadFiles } from "../project-files";

export default defineTool({
  name: "read_file",
  title: "Read a project file",
  description:
    "Read the current contents of one file in a Black Whole project. Returns the exact text so you can edit it precisely.",
  inputSchema: {
    projectId: z.string().describe("The project id (UUID)."),
    path: z.string().describe("File path, e.g. index.html or src/app.js."),
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ projectId, path }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    try {
      const { files } = await loadFiles(ctx, projectId);
      const hit = files.find((f) => f.path === path);
      if (!hit) {
        return {
          content: [
            {
              type: "text",
              text: `No file at ${path}. Existing files: ${files.map((f) => f.path).join(", ") || "(none)"}`,
            },
          ],
          isError: true,
        };
      }
      return {
        content: [{ type: "text", text: hit.content }],
        structuredContent: { path: hit.path, content: hit.content },
      };
    } catch (e) {
      return {
        content: [{ type: "text", text: e instanceof Error ? e.message : "Failed" }],
        isError: true,
      };
    }
  },
});
