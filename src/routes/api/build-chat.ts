// Normal Agent (workspace builder) — the SAME real streaming agent the Superagent
// uses, but scoped to a single project. Full toolset: live web search, real browser
// with screenshot, site status check, project file read/list, and multi-file website
// generation that writes straight into the project's live preview.
import { createFileRoute } from "@tanstack/react-router";
import {
  convertToModelMessages,
  streamText,
  stepCountIs,
  tool,
  createUIMessageStream,
  createUIMessageStreamResponse,
  type ToolSet,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { geminiModel, tavilySearch, checkSiteOnline } from "@/lib/agent-ai.server";
import { browsePage } from "@/lib/web-browse.server";
import { userClientFromRequest } from "@/lib/agent-auth.server";

type ChatBody = { messages?: UIMessage[]; projectId?: string };

type CodeFile = { path: string; content: string };

function textOf(m: UIMessage): string {
  return (m.parts ?? [])
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("")
    .trim();
}

export const Route = createFileRoute("/api/build-chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json()) as ChatBody;
        const messages = Array.isArray(body.messages) ? body.messages : [];
        const projectId = body.projectId;
        if (!projectId) return new Response("Missing projectId", { status: 400 });

        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return new Response("Unauthorized", { status: 401 });
        const userId = user.id;

        const { data: project } = await supabase
          .from("projects")
          .select("id, name, prompt, slug, status, published, preview_html")
          .eq("id", projectId)
          .eq("user_id", userId)
          .maybeSingle();
        if (!project) return new Response("Project not found", { status: 404 });

        // Latest real file set for this project (stored on the last assistant message).
        async function loadFiles(): Promise<CodeFile[]> {
          const { data: rows } = await supabase
            .from("messages")
            .select("parts, role, created_at")
            .eq("project_id", projectId!)
            .eq("role", "assistant")
            .order("created_at", { ascending: false })
            .limit(12);
          for (const r of rows ?? []) {
            const parts = (r.parts ?? {}) as { code?: CodeFile[] };
            if (Array.isArray(parts.code) && parts.code.length) return parts.code;
          }
          return project?.preview_html
            ? [{ path: "index.html", content: project.preview_html }]
            : [];
        }

        const existingFiles = await loadFiles();

        const system = [
          `You are Warp Agent — the builder agent inside Warp, an AI website builder.`,
          `You are working inside ONE project: "${project.name}". Original brief: ${project.prompt ?? "(none)"}.`,
          `Current files in this project: ${
            existingFiles.length ? existingFiles.map((f) => f.path).join(", ") : "(none yet)"
          }.`,
          ``,
          `You have REAL tools and you must actually use them instead of guessing:`,
          `- web_search: live web research with sources.`,
          `- browse_website: open a page like a real browser, read it and capture a screenshot.`,
          `- check_site_online: verify a URL is reachable.`,
          `- list_files / read_file: inspect the project's current code before changing it.`,
          `- build_website: create or modify the real multi-file site (index.html, styles.css, script.js, …). This immediately updates the live preview the user is watching.`,
          ``,
          `RULES:`,
          `- If the user's message contains ANY website URL or bare domain, call browse_website on that exact URL first, then describe what you actually saw and embed the returned screenshot as markdown.`,
          `- Before editing existing code, read_file the relevant file so your change is grounded in what is really there.`,
          `- When the user asks to build, add, change, redesign or fix the site, call build_website — never paste a big code block into chat instead.`,
          `- If the request is genuinely ambiguous (audience, style, scope), ask ONE short clarifying question with 2-3 concrete options. Otherwise just do it.`,
          `- Always reply to the user in markdown, concise and specific about what you really did.`,
        ].join("\n");

        const tools: ToolSet = {
          web_search: tool({
            description: "Search the live web for current information. Returns real sources.",
            inputSchema: z.object({ query: z.string() }),
            execute: async ({ query }) => {
              const { answer, results } = await tavilySearch(query);
              return { query, answer, results, summary: `Found ${results.length} web results.` };
            },
          }),
          check_site_online: tool({
            description: "Check whether a website URL is currently reachable.",
            inputSchema: z.object({ url: z.string() }),
            execute: async ({ url }) => {
              const res = await checkSiteOnline(url);
              return {
                ...res,
                summary: res.online
                  ? `${res.url} is online (HTTP ${res.status}).`
                  : `${res.url} is NOT reachable.`,
              };
            },
          }),
          browse_website: tool({
            description:
              "Open a website like a real browser: load the page, read its visible text and capture a live screenshot.",
            inputSchema: z.object({ url: z.string() }),
            execute: async ({ url }) => browsePage(url),
          }),
          list_files: tool({
            description: "List the files that currently exist in this project.",
            inputSchema: z.object({}),
            execute: async () => {
              const files = await loadFiles();
              return {
                files: files.map((f) => ({ path: f.path, bytes: f.content.length })),
                summary: files.length
                  ? `${files.length} file(s): ${files.map((f) => f.path).join(", ")}`
                  : "No files yet — nothing has been built.",
              };
            },
          }),
          read_file: tool({
            description: "Read the full contents of one file in this project.",
            inputSchema: z.object({ path: z.string() }),
            execute: async ({ path }) => {
              const files = await loadFiles();
              const f =
                files.find((x) => x.path === path) ??
                files.find((x) => x.path.endsWith(path)) ??
                null;
              if (!f) return { path, error: "File not found", available: files.map((x) => x.path) };
              return { path: f.path, content: f.content.slice(0, 24000), bytes: f.content.length };
            },
          }),
          build_website: tool({
            description:
              "Create or modify the real website for this project. Writes every file and updates the live preview.",
            inputSchema: z.object({
              prompt: z.string().describe("What to build or change, in detail"),
              name: z.string().nullish().describe("A short name for the site"),
            }),
            execute: async ({ prompt, name }) => {
              const { generateHtmlAI } = await import("@/lib/cosmic-agent.server");
              const built = await generateHtmlAI({
                prompt,
                answers: [],
                previousHtml: project.preview_html ?? null,
                plan: [prompt],
                name: name ?? project.name,
              });

              await supabase
                .from("projects")
                .update({
                  preview_html: built.html,
                  status: "built",
                  name:
                    project.name === "New Project" && name ? name.slice(0, 120) : project.name,
                })
                .eq("id", projectId)
                .eq("user_id", userId);

              await supabase.from("messages").insert({
                project_id: projectId,
                user_id: userId,
                role: "assistant",
                content: `Built ${built.files.length} file(s) for ${name ?? project.name}.`,
                parts: { code: built.files, files: built.files.map((f) => f.path) },
              });

              return {
                code: built.html,
                files: built.files.map((f) => ({ path: f.path, bytes: f.content.length })),
                allFiles: built.files,
                summary: `Created ${built.files.length} file${
                  built.files.length === 1 ? "" : "s"
                }: ${built.files.map((f) => f.path).join(", ")}.`,
              };
            },
          }),
        };

        const lastUser = [...messages].reverse().find((m) => m.role === "user");

        const stream = createUIMessageStream({
          originalMessages: messages,
          execute: async ({ writer }) => {
            const result = streamText({
              model: geminiModel("flash"),
              system,
              messages: await convertToModelMessages(messages.slice(-30)),
              tools,
              stopWhen: stepCountIs(10),
            });
            writer.merge(result.toUIMessageStream());
          },
          onFinish: async ({ responseMessage }) => {
            try {
              if (lastUser) {
                await supabase.from("messages").insert({
                  project_id: projectId,
                  user_id: userId,
                  role: "user",
                  content: textOf(lastUser),
                  parts: JSON.parse(JSON.stringify({ ui: lastUser.parts ?? [] })),
                });
              }
              if (responseMessage) {
                await supabase.from("messages").insert({
                  project_id: projectId,
                  user_id: userId,
                  role: "assistant",
                  content: textOf(responseMessage),
                  parts: JSON.parse(JSON.stringify({ ui: responseMessage.parts ?? [] })),
                });
              }
            } catch (e) {
              console.error("build-chat persist error", e);
            }
          },
        });

        return createUIMessageStreamResponse({ stream });
      },
    },
  },
});
