// Real streaming conversational agent — OpenAI gpt-4o with tool calling.
// This is a raw HTTP streaming endpoint (AI SDK UI transport), not a createServerFn.
import { createFileRoute } from "@tanstack/react-router";
import {
  convertToModelMessages,
  streamText,
  stepCountIs,
  tool,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { agentModel, tavilySearch, generateSiteHtml, generateRunReport } from "@/lib/agent-ai.server";
import { userClientFromRequest } from "@/lib/agent-auth.server";

type ChatBody = {
  messages?: UIMessage[];
  agentId?: string;
  mentionedProjectId?: string | null;
};

function textOf(m: UIMessage): string {
  return (m.parts ?? [])
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("")
    .trim();
}

export const Route = createFileRoute("/api/agent-chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json()) as ChatBody;
        const messages = Array.isArray(body.messages) ? body.messages : [];
        const agentId = body.agentId;
        const mentionedProjectId = body.mentionedProjectId ?? null;

        if (!agentId) return new Response("Missing agentId", { status: 400 });

        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return new Response("Unauthorized", { status: 401 });
        const userId = user.id;

        // Confirm the agent belongs to this user.
        const { data: agent } = await supabase
          .from("agents")
          .select("id, name, instructions")
          .eq("id", agentId)
          .eq("user_id", userId)
          .maybeSingle();
        if (!agent) return new Response("Agent not found", { status: 404 });

        // Durable memory.
        const { data: memory } = await supabase
          .from("agent_memory")
          .select("kind, content")
          .eq("agent_id", agentId)
          .order("importance", { ascending: false })
          .limit(12);

        // Grounded project context (@mention).
        let projectContext = "";
        if (mentionedProjectId) {
          const { data: project } = await supabase
            .from("projects")
            .select("id, name, prompt, slug, status, published, preview_html, published_html")
            .eq("id", mentionedProjectId)
            .eq("user_id", userId)
            .maybeSingle();
          if (project) {
            const html = project.published_html || project.preview_html || "";
            const plain = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 2500);
            projectContext = [
              `\n\n=== GROUNDED PROJECT CONTEXT (the user mentioned this project) ===`,
              `Name: ${project.name}`,
              `Original brief: ${project.prompt ?? "(none)"}`,
              `Status: ${project.status}${project.published ? " (published)" : ""}`,
              project.slug ? `Live URL path: /p/${project.slug}` : "",
              `Current site content (stripped): ${plain || "(empty — nothing built yet)"}`,
              `When the user asks to build/modify this site, call generate_website with project_id="${project.id}".`,
              `=== END PROJECT CONTEXT ===`,
            ]
              .filter(Boolean)
              .join("\n");
          }
        }

        const memoryBlock = (memory ?? []).length
          ? (memory ?? []).map((m) => `- [${m.kind}] ${m.content}`).join("\n")
          : "(no prior memory)";

        const system = [
          `You are "${agent.name}", a chat-first autonomous superagent inside Warp — a platform that turns ideas into live websites.`,
          `Standing instructions: ${agent.instructions || "Be proactive, helpful, and grounded in real data."}`,
          `You have real tools. Use them instead of guessing:`,
          `- web_search: for current/external facts you don't reliably know (latest versions, prices, availability, news).`,
          `- generate_website: whenever the user asks to build/create/modify a website, landing page, or section. This renders a LIVE preview for the user.`,
          `- query_project_data: to inspect one of the user's projects in detail.`,
          `- create_automation: to set up a recurring/triggered task for the user.`,
          `- run_automation: to execute an existing automation now.`,
          `Cite web results inline as markdown links. Be concise and use markdown.`,
          `Prior memory:\n${memoryBlock}`,
          projectContext,
        ].join("\n");

        const tools = {
          web_search: tool({
            description:
              "Search the live web for current or external information. Returns top results with titles, snippets, and URLs.",
            inputSchema: z.object({ query: z.string().describe("The search query") }),
            execute: async ({ query }) => {
              const { answer, results } = await tavilySearch(query);
              return { query, answer, results };
            },
          }),
          generate_website: tool({
            description:
              "Generate or modify a complete, live website/page/section from a natural-language prompt. Renders an inline live preview for the user.",
            inputSchema: z.object({
              prompt: z.string().describe("What to build or change"),
              project_id: z
                .string()
                .nullish()
                .describe("Existing project id to iterate on, if any"),
            }),
            execute: async ({ prompt, project_id }) => {
              const pid = project_id ?? mentionedProjectId ?? null;
              let previousHtml: string | null = null;
              if (pid) {
                const { data: proj } = await supabase
                  .from("projects")
                  .select("preview_html, published_html")
                  .eq("id", pid)
                  .eq("user_id", userId)
                  .maybeSingle();
                previousHtml = proj?.preview_html || proj?.published_html || null;
              }
              if (!previousHtml) {
                const { data: prev } = await supabase
                  .from("agent_generated_sites")
                  .select("generated_code")
                  .eq("agent_id", agentId)
                  .order("version", { ascending: false })
                  .limit(1)
                  .maybeSingle();
                previousHtml = prev?.generated_code ?? null;
              }

              const html = await generateSiteHtml({ prompt, previousHtml });

              const { data: last } = await supabase
                .from("agent_generated_sites")
                .select("version")
                .eq("agent_id", agentId)
                .order("version", { ascending: false })
                .limit(1)
                .maybeSingle();
              const version = (last?.version ?? 0) + 1;

              const { data: site } = await supabase
                .from("agent_generated_sites")
                .insert({
                  agent_id: agentId,
                  user_id: userId,
                  project_id: pid,
                  prompt,
                  generated_code: html,
                  code_type: "html",
                  version,
                })
                .select("id, version, project_id")
                .single();

              return {
                site_id: site?.id ?? null,
                version,
                project_id: pid,
                code: html,
                summary: `Generated version ${version} (${html.length.toLocaleString()} chars).`,
              };
            },
          }),
          query_project_data: tool({
            description: "Inspect one of the user's projects in detail to answer questions about it.",
            inputSchema: z.object({
              project_id: z.string(),
              question: z.string().nullish(),
            }),
            execute: async ({ project_id }) => {
              const { data: project } = await supabase
                .from("projects")
                .select("id, name, prompt, slug, status, published, preview_html, published_html, updated_at")
                .eq("id", project_id)
                .eq("user_id", userId)
                .maybeSingle();
              if (!project) return { error: "Project not found" };
              const html = project.published_html || project.preview_html || "";
              return {
                name: project.name,
                brief: project.prompt,
                status: project.status,
                published: project.published,
                url_path: project.slug ? `/p/${project.slug}` : null,
                updated_at: project.updated_at,
                content_excerpt: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 2000),
              };
            },
          }),
          create_automation: tool({
            description: "Create a recurring/triggered automation for the user's agent.",
            inputSchema: z.object({
              name: z.string(),
              type: z
                .enum(["monitor", "report", "leads", "alert", "seo", "custom"])
                .nullish(),
            }),
            execute: async ({ name, type }) => {
              const { data, error } = await supabase
                .from("agent_automations")
                .insert({
                  agent_id: agentId,
                  user_id: userId,
                  name,
                  type: type ?? "custom",
                  status: "active",
                })
                .select("id, name, type")
                .single();
              if (error) return { error: error.message };
              return { created: true, automation: data };
            },
          }),
          run_automation: tool({
            description: "Run one of the user's existing automations right now and report the result.",
            inputSchema: z.object({ automation_id: z.string() }),
            execute: async ({ automation_id }) => {
              const { data: auto } = await supabase
                .from("agent_automations")
                .select("id, name, type")
                .eq("id", automation_id)
                .eq("user_id", userId)
                .maybeSingle();
              if (!auto) return { error: "Automation not found" };
              const report = await generateRunReport({
                automationName: auto.name,
                automationType: auto.type,
                agentName: agent.name,
              });
              await supabase
                .from("agent_automations")
                .update({ last_run: new Date().toISOString() })
                .eq("id", automation_id);
              await supabase.from("agent_runs").insert({
                agent_id: agentId,
                user_id: userId,
                automation_id,
                status: "completed",
                summary: report.slice(0, 200),
                output: report,
              });
              return { ran: true, name: auto.name, report };
            },
          }),
        };

        const result = streamText({
          model: agentModel(),
          system,
          messages: await convertToModelMessages(messages),
          tools,
          stopWhen: stepCountIs(8),
        });

        return result.toUIMessageStreamResponse({
          originalMessages: messages,
          onFinish: async ({ responseMessage }) => {
            try {
              const lastUser = [...messages].reverse().find((m) => m.role === "user");
              if (lastUser) {
                await supabase.from("agent_messages").insert({
                  agent_id: agentId,
                  user_id: userId,
                  role: "user",
                  content: textOf(lastUser),
                  tool_calls: JSON.parse(JSON.stringify(lastUser.parts ?? [])),
                  mentioned_project_id: mentionedProjectId,
                });
              }
              if (responseMessage) {
                await supabase.from("agent_messages").insert({
                  agent_id: agentId,
                  user_id: userId,
                  role: "assistant",
                  content: textOf(responseMessage),
                  tool_calls: JSON.parse(JSON.stringify(responseMessage.parts ?? [])),
                  mentioned_project_id: mentionedProjectId,
                });
              }
            } catch (e) {
              console.error("agent-chat persist error", e);
            }
          },
        });
      },
    },
  },
});
