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
  name: "create_project",
  title: "Create project",
  description: "Create a new Black Whole project for the signed-in user with a name and an optional prompt.",
  inputSchema: {
    name: z.string().trim().min(1).describe("A short name for the project."),
    prompt: z.string().optional().describe("Optional description of what the project should build."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ name, prompt }, ctx) => {
    const userId = ctx.getUserId();
    if (!ctx.isAuthenticated() || !userId)
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const client = supabaseForUser(ctx);
    // Free-plan limit (audit 3.4): 3 websites, same cap as createProject.
    // The caller's own subscriptions row (RLS: own rows readable) decides
    // the plan; anything not live-active is free. Keep in sync with
    // FREE_PROJECT_LIMIT in src/lib/projects.functions.ts.
    const { data: sub } = await client
      .from("subscriptions")
      .select("plan, status, current_period_end")
      .eq("user_id", userId)
      .maybeSingle();
    const live =
      !!sub &&
      sub.status === "active" &&
      (!sub.current_period_end || new Date(sub.current_period_end) > new Date());
    const plan = live ? (sub as { plan: string }).plan : "free";
    if (plan === "free") {
      const { count } = await client
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);
      if ((count ?? 0) >= 3) {
        return {
          content: [
            {
              type: "text",
              text: "The Free plan includes up to 3 websites. Upgrade to Pro to create more.",
            },
          ],
          isError: true,
        };
      }
    }
    const { data, error } = await client
      .from("projects")
      .insert({ user_id: userId, name, prompt: prompt ?? null })
      .select()
      .single();
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data) }],
      structuredContent: { project: data },
    };
  },
});
