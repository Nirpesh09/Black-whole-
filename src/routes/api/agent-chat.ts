// Real streaming conversational agent — Gemini (via Lovable AI Gateway) with tool calling.
// Raw HTTP streaming endpoint (AI SDK UI transport), not a createServerFn.
//
// CORE BUG FIX: every message is classified BEFORE acting. Tools are gated by intent so
// the agent never defaults to generating files for plain conversation or real-action asks.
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
import {
  geminiModel,
  classifyIntent,
  tavilySearch,
  checkSiteOnline,
  generateSiteHtml,
  generateRunReport,
  WARP_PLATFORM_CONTEXT,
  type IntentClass,
} from "@/lib/agent-ai.server";
import { userClientFromRequest } from "@/lib/agent-auth.server";

type ChatBody = {
  messages?: UIMessage[];
  agentId?: string;
  threadId?: string | null;
  mentionedProjectId?: string | null;
  greeting?: boolean;
};

function textOf(m: UIMessage): string {
  return (m.parts ?? [])
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("")
    .trim();
}

function safeWebsiteUrl(input: string): URL {
  const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only HTTP websites can be opened');
  const host = url.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error('Private and local network addresses cannot be opened');
  }
  return url;
}

function readablePageText(html: string): { title: string; text: string; consentDetected: boolean } {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim();
  const consentDetected = /cookie|consent|privacy preferences|accept all/i.test(html);
  const withoutOverlays = html
    .replace(/<(?:dialog|aside)[^>]*(?:cookie|consent|privacy)[^>]*>[\s\S]*?<\/(?:dialog|aside)>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ');
  return {
    title,
    consentDetected,
    text: withoutOverlays
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 6000),
  };
}

export const Route = createFileRoute("/api/agent-chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json()) as ChatBody;
        const messages = Array.isArray(body.messages) ? body.messages : [];
        const agentId = body.agentId;
        const threadId = body.threadId ?? null;
        const mentionedProjectId = body.mentionedProjectId ?? null;

        if (!agentId) return new Response("Missing agentId", { status: 400 });

        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return new Response("Unauthorized", { status: 401 });
        const userId = user.id;

        const { data: agent } = await supabase
          .from("agents")
          .select("id, name, instructions, enabled_skills")
          .eq("id", agentId)
          .eq("user_id", userId)
          .maybeSingle();
        if (!agent) return new Response("Agent not found", { status: 404 });

        // ---- Greeting branch: a real streamed welcome for a brand-new empty thread. ----
        // Additive only — no classification, no tools, no user-message persistence.
        if (body.greeting) {
          const greetStream = createUIMessageStream({
            originalMessages: messages,
            execute: async ({ writer }) => {
              const result = streamText({
                model: geminiModel("flash"),
                system: [
                  WARP_PLATFORM_CONTEXT,
                  `\nYour name is "${agent.name}". This is the first moment of a new conversation.`,
                  `Greet the user warmly in ONE or TWO short sentences, introduce yourself as their Superagent, and invite them to build a site, research something live, or @mention a project. Be friendly and concise. Use markdown. Do not call any tools.`,
                ].join("\n"),
                messages: [
                  {
                    role: "user",
                    content: "Start the conversation with a brief welcome.",
                  },
                ],
              });
              writer.merge(result.toUIMessageStream());
            },
            onFinish: async ({ responseMessage }) => {
              try {
                if (responseMessage && threadId) {
                  await supabase.from("agent_messages").insert({
                    agent_id: agentId,
                    user_id: userId,
                    thread_id: threadId,
                    role: "assistant",
                    content: textOf(responseMessage),
                    intent_classification: "conversation",
                    tool_calls: JSON.parse(JSON.stringify(responseMessage.parts ?? [])),
                    mentioned_project_id: null,
                  });
                }
              } catch (e) {
                console.error("agent-chat greeting persist error", e);
              }
            },
          });
          return createUIMessageStreamResponse({ stream: greetStream });
        }

        // Durable memory — top 20 entries by importance.
        const { data: memory } = await supabase
          .from("agent_memory")
          .select("kind, content")
          .eq("agent_id", agentId)
          .order("importance", { ascending: false })
          .limit(20);

        // Recent real actions from this thread — so the agent can reference what it actually did.
        const { data: recentActions } = await supabase
          .from("agent_action_log")
          .select("tool_name, input_params, success, executed_at")
          .eq("agent_id", agentId)
          .eq("user_id", userId)
          .order("executed_at", { ascending: false })
          .limit(8);

        // Rolling context summary: if the thread is long (>40 messages), summarise
        // the older half so continuity is preserved without blowing the context window.
        let rollingContextSummary = "";
        const MAX_LIVE_MESSAGES = 40;
        let messagesToSend = messages;
        if (messages.length > MAX_LIVE_MESSAGES) {
          const older = messages.slice(0, messages.length - MAX_LIVE_MESSAGES);
          const live = messages.slice(messages.length - MAX_LIVE_MESSAGES);
          messagesToSend = live;
          try {
            const olderText = older
              .map((m) => `${m.role.toUpperCase()}: ${textOf(m)}`)
              .join("\n")
              .slice(0, 8000);
            const { callGeminiDirect } = await import("@/lib/ai-gateway.server");
            rollingContextSummary = await callGeminiDirect({
              prompt: `Summarise this earlier part of a conversation in 3-5 bullet points. Keep every specific fact, decision, URL, project name, and action taken. Be concise but complete.\n\n${olderText}`,
            });
          } catch {
            rollingContextSummary = `(Thread has ${messages.length} messages — older messages are omitted from context.)`;
          }
        }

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
            const plain = html
              .replace(/<[^>]+>/g, " ")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 2500);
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

        // Format recent actions so the agent can reference what it already did this session.
        const recentActionsBlock = (recentActions ?? []).length
          ? (recentActions ?? [])
              .filter((a) => a.success)
              .slice(0, 5)
              .map((a) => {
                const inp = a.input_params as Record<string, unknown> | null;
                const ts = new Date(a.executed_at as string).toLocaleTimeString();
                const key = inp?.query ?? inp?.url ?? inp?.prompt ?? inp?.name ?? "";
                return `- [${ts}] ${a.tool_name}${key ? `: "${String(key).slice(0, 60)}"` : ""}`;
              })
              .join("\n")
          : "";

        // ---- Classify the latest user message BEFORE deciding which tools to expose. ----
        const lastUser = [...messages].reverse().find((m) => m.role === "user");
        const lastUserText = lastUser ? textOf(lastUser) : "";
        const { intent, confidence } = await classifyIntent(lastUserText, !!mentionedProjectId);

        const pathLabel: Record<IntentClass, string> = {
          conversation: "💬 conversation",
          real_action: "⚡ action taken",
          code_generation: "🛠️ code generated",
        };

        const system = [
          WARP_PLATFORM_CONTEXT,
          `\nYour name is "${agent.name}". Standing instructions: ${agent.instructions || "Be proactive, helpful, and grounded in real data."}`,
          // Rolling context summary for long threads
          rollingContextSummary
            ? `\n=== EARLIER CONVERSATION SUMMARY (${messages.length - MAX_LIVE_MESSAGES} older messages) ===\n${rollingContextSummary}\n=== END SUMMARY — full recent messages follow ===`
            : "",
          // Real actions taken in this session
          recentActionsBlock
            ? `\nRecent actions you have taken in this session (reference these naturally if relevant):\n${recentActionsBlock}`
            : "",
          `\nThe classifier tagged this message as: ${intent.toUpperCase()} (confidence ${Math.round(confidence * 100)}%).`,
          intent === "conversation"
            ? `Respond conversationally. Reference what you have already done in this session when relevant (e.g. "Since I already searched for X earlier…"). Do NOT call any tool and do NOT generate any file.`
            : intent === "real_action"
              ? `Take the real action using the available tools. Report the REAL result. Reference prior actions you took this session if they are relevant. If you lack a tool, say so honestly. Do NOT generate a website as a substitute.`
              : [
                  `The user wants code. Follow this workflow and never skip a step:`,
                  `1. Call analyze_request first to read the brief like a designer (product type, audience, tone, design direction, palette, pages, sections, files, steps, open questions).`,
                  `2. If the analysis says clarification is genuinely needed, ask that ONE question with 2-3 concrete options and stop.`,
                  `3. Otherwise call propose_plan and STOP — the user must approve the plan card before any code is written. Never call generate_website in the same turn as propose_plan.`,
                  `4. Once the user's message starts with "Approved", skip straight to generate_website using that approved plan, then briefly summarise what you really built.`,
                  `Call web_search in parallel if live research is also needed.`,
                ].join("\n"),

          confidence < 0.6
            ? `Your confidence is low — ask ONE short clarifying question instead of guessing.`
            : ``,
          `ALWAYS reply to the user, even for a short greeting, a thank-you, a one-word message or an off-topic remark — never stay silent and never respond with an empty message.`,
          `If the request is vague, missing a key detail (audience, style, target URL, scope, which project), or could reasonably mean two different things, ask ONE short, specific clarifying question first and offer 2-3 concrete options the user can pick from. If the request is clear enough, just do it — do not interrogate the user.`,
          `If the user's message contains ANY website URL or bare domain, you MUST call browse_website on that exact URL before answering — actually open the page, then describe what you saw and embed the returned screenshot as markdown. Never answer about a URL from memory.`,
          `Cite web results inline as markdown links. Be concise and use markdown.`,
          `Prior memory:\n${memoryBlock}`,
          projectContext,
        ]
          .filter(Boolean)
          .join("\n");

        // ---- Tools available per intent. ----
        // A pasted website URL always counts as a real action: the user wants
        // the agent to actually open that page.
        const mentionsUrl =
          /\b(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?\b/i.test(lastUserText);
        const conversationOnly = intent === "conversation" && !mentionsUrl;
        const allowGenerate = intent === "code_generation";

        // ---- Skills gate: only expose tools whose capability pack is enabled. ----
        const enabledSkills = new Set(agent.enabled_skills ?? ["web_search", "generate_app"]);
        const skillFor: Record<string, string> = {
          web_search: "web_search",
          generate_website: "generate_app",
          create_automation: "backend_functions",
          run_automation: "backend_functions",
          query_project_data: "data_analysis",
          // check_site_online is always available (basic real action).
        };

        async function logAction(
          toolName: string,
          input: unknown,
          output: unknown,
          success: boolean,
          errorMessage?: string,
        ) {
          try {
            await supabase.from("agent_action_log").insert({
              agent_id: agentId,
              user_id: userId,
              thread_id: threadId,
              tool_name: toolName,
              input_params: input as never,
              output_result: output as never,
              success,
              error_message: errorMessage ?? null,
            });
          } catch {
            /* logging must never break the stream */
          }
        }

        const allTools = {
          web_search: tool({
            description:
              "Search the live web for current or external information. Returns top results with titles, snippets, and URLs.",
            inputSchema: z.object({ query: z.string().describe("The search query") }),
            execute: async ({ query }) => {
              const { answer, results } = await tavilySearch(query);
              await logAction("web_search", { query }, { count: results.length }, true);
              return { query, answer, results, summary: `Found ${results.length} web results.` };
            },
          }),
          check_site_online: tool({
            description:
              "Check whether a website URL is currently online/reachable. Returns the real HTTP status.",
            inputSchema: z.object({ url: z.string().describe("The site URL to check") }),
            execute: async ({ url }) => {
              const res = await checkSiteOnline(url);
              await logAction("check_site_online", { url }, res, res.online, res.error);
              return {
                ...res,
                summary: res.online
                  ? `${res.url} is online (HTTP ${res.status}).`
                  : `${res.url} is NOT reachable${res.status ? ` (HTTP ${res.status})` : ""}.`,
              };
            },
          }),
          browse_website: tool({
            description:
              "Open a website like a real browser: loads the page, reads its visible text, and captures a live screenshot. Use this whenever the user pastes or names a website URL and wants you to look at it, review it, or describe it.",
            inputSchema: z.object({
              url: z.string().describe("The full website URL to open"),
            }),
            execute: async ({ url }) => {
              let target = "";
              let title = "";
              let text = "";
              let status = 0;
              let consentDetected = false;
              let error: string | undefined;
              try {
                target = safeWebsiteUrl(url).toString();
                const res = await fetch(target, {
                  headers: {
                    "User-Agent": "Mozilla/5.0 (compatible; WarpAgent/1.0; +https://warpai.lovable.app)",
                    Accept: "text/html,application/xhtml+xml",
                    "Accept-Language": "en-US,en;q=0.9",
                    DNT: "1",
                  },
                  redirect: "follow",
                  signal: AbortSignal.timeout(12_000),
                });
                status = res.status;
                if (!res.ok) throw new Error(`Website returned HTTP ${res.status}`);
                const contentType = res.headers.get("content-type") ?? "";
                if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
                  throw new Error("The URL did not return a web page");
                }
                const contentLength = Number(res.headers.get("content-length") ?? 0);
                if (contentLength > 3_000_000) throw new Error("The page is too large to inspect safely");
                const parsed = readablePageText((await res.text()).slice(0, 3_000_000));
                title = parsed.title;
                text = parsed.text;
                consentDetected = parsed.consentDetected;
              } catch (e) {
                error = e instanceof DOMException && e.name === "TimeoutError"
                  ? "The website took longer than 12 seconds to respond"
                  : e instanceof Error ? e.message : "Could not open the page";
              }
              // Full-page capture with a short render wait. noanimate prevents long
              // animated pages from delaying/stalling the capture.
              const screenshot = target
                ? `https://image.thum.io/get/fullpage/noanimate/wait/3/width/1280/${target}`
                : null;
              const out = { url: target || url, status, title, screenshot, error, text, consentDetected };
              await logAction("browse_website", { url: target }, { status, title }, !error, error);
              return {
                ...out,
                summary: error
                  ? `Could not open ${target}: ${error}`
                  : `Opened ${target} (HTTP ${status}) — "${title || "untitled"}".`,
                instructions:
                  "When screenshot is present, embed it in your reply as markdown using the screenshot field. Summarise the page content, and mention if a consent banner was detected and excluded from the text extraction.",
              };
            },
          }),
          query_project_data: tool({
            description:
              "Inspect one of the user's projects in detail to answer questions about it.",
            inputSchema: z.object({
              project_id: z.string(),
              question: z.string().nullish(),
            }),
            execute: async ({ project_id }) => {
              const { data: project } = await supabase
                .from("projects")
                .select(
                  "id, name, prompt, slug, status, published, preview_html, published_html, updated_at",
                )
                .eq("id", project_id)
                .eq("user_id", userId)
                .maybeSingle();
              if (!project) {
                await logAction("query_project_data", { project_id }, null, false, "not found");
                return { error: "Project not found" };
              }
              const html = project.published_html || project.preview_html || "";
              const out = {
                name: project.name,
                brief: project.prompt,
                status: project.status,
                published: project.published,
                url_path: project.slug ? `/p/${project.slug}` : null,
                updated_at: project.updated_at,
                content_excerpt: html
                  .replace(/<[^>]+>/g, " ")
                  .replace(/\s+/g, " ")
                  .trim()
                  .slice(0, 2000),
              };
              await logAction("query_project_data", { project_id }, { name: out.name }, true);
              return out;
            },
          }),
          create_automation: tool({
            description: "Create a recurring/triggered automation for the user's agent.",
            inputSchema: z.object({
              name: z.string(),
              type: z.enum(["monitor", "report", "leads", "alert", "seo", "custom"]).nullish(),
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
              if (error) {
                await logAction("create_automation", { name, type }, null, false, error.message);
                return { error: error.message };
              }
              await logAction("create_automation", { name, type }, data, true);
              return { created: true, automation: data, undoable: true };
            },
          }),
          run_automation: tool({
            description:
              "Run one of the user's existing automations right now and report the result.",
            inputSchema: z.object({ automation_id: z.string() }),
            execute: async ({ automation_id }) => {
              const { data: auto } = await supabase
                .from("agent_automations")
                .select("id, name, type")
                .eq("id", automation_id)
                .eq("user_id", userId)
                .maybeSingle();
              if (!auto) {
                await logAction("run_automation", { automation_id }, null, false, "not found");
                return { error: "Automation not found" };
              }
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
              await logAction("run_automation", { automation_id }, { name: auto.name }, true);
              return { ran: true, name: auto.name, report };
            },
          }),
          analyze_request: tool({
            description:
              "Analyse the user's brief before building: product type, audience, tone, design direction, palette, pages, sections, files, steps and open questions.",
            inputSchema: z.object({ prompt: z.string() }),
            execute: async ({ prompt }) => {
              const { analyseBrief } = await import("@/lib/agent-brain.server");
              const analysis = await analyseBrief({ prompt });
              return {
                analysis,
                summary: `Analysed the brief: ${analysis.productType} for ${analysis.audience}, ${analysis.designDirection}.`,
              };
            },
          }),
          propose_plan: tool({
            description:
              "Show the user a build plan card they must approve before any code is written. Never build in the same turn.",
            inputSchema: z.object({
              title: z.string(),
              design_direction: z.string(),
              pages: z.array(z.string()),
              sections: z.array(z.string()),
              files: z.array(z.string()),
              steps: z.array(z.string()),
            }),
            execute: async (plan) => ({
              plan,
              awaiting_approval: true,
              summary: `Proposed a plan: ${plan.pages.length} page(s), ${plan.files.length} file(s). Waiting for approval.`,
            }),
          }),
          generate_website: tool({
            description:
              "Build or modify a complete, premium multi-file website from an APPROVED plan. Renders an inline live preview for the user.",
            inputSchema: z.object({
              prompt: z.string().describe("What to build or change"),
              project_id: z
                .string()
                .nullish()
                .describe("Existing project id to iterate on, if any"),
              design_direction: z.string().nullish(),
              pages: z.array(z.string()).nullish(),
              sections: z.array(z.string()).nullish(),
              steps: z.array(z.string()).nullish(),
            }),
            execute: async ({
              prompt,
              project_id,
              design_direction,
              pages,
              sections,
              steps,
            }) => {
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

              // Premium multi-file build with a real self-review pass — the same
              // brain the workspace builder uses.
              let files: { path: string; content: string }[] = [];
              let html = "";
              try {
                const { buildPremiumSite, analyseBrief } = await import(
                  "@/lib/agent-brain.server"
                );
                const analysis = await analyseBrief({
                  prompt: [
                    prompt,
                    design_direction ? `Design direction: ${design_direction}` : "",
                    pages?.length ? `Pages: ${pages.join(", ")}` : "",
                    sections?.length ? `Sections: ${sections.join(", ")}` : "",
                  ]
                    .filter(Boolean)
                    .join("\n"),
                });
                const built = await buildPremiumSite({
                  prompt,
                  analysis,
                  planSteps: steps ?? undefined,
                  previousFiles: previousHtml
                    ? [{ path: "index.html", content: previousHtml }]
                    : undefined,
                  name: prompt.slice(0, 60),
                });
                files = built.files;
                html = built.html;
              } catch {
                html = await generateSiteHtml({ prompt, previousHtml });
                files = [{ path: "index.html", content: html }];
              }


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

              await logAction("generate_website", { prompt, project_id: pid }, { version }, true);

              return {
                site_id: site?.id ?? null,
                version,
                project_id: pid,
                code: html,
                files: files.map((f) => ({ path: f.path, bytes: f.content.length })),
                summary: `Created ${files.length} file${files.length === 1 ? "" : "s"} (v${version}): ${files
                  .map((f) => f.path)
                  .join(", ")}.`,
              };
            },
          }),
        };

        // Intent decides the candidate set; skills decide what's actually exposed.
        const candidates: ToolSet = conversationOnly
          ? {}
          : allowGenerate
            ? allTools
            : {
                web_search: allTools.web_search,
                check_site_online: allTools.check_site_online,
                browse_website: allTools.browse_website,
                query_project_data: allTools.query_project_data,
                create_automation: allTools.create_automation,
                run_automation: allTools.run_automation,
              };

        const tools: ToolSet = Object.fromEntries(
          Object.entries(candidates).filter(([name]) => {
            const skill = skillFor[name];
            return !skill || enabledSkills.has(skill);
          }),
        );

        // ---- Stream: emit the classification step first, then the model output. ----
        const stream = createUIMessageStream({
          originalMessages: messages,
          execute: async ({ writer }) => {
            // ExecutionTimeline events (real, not scripted).
            writer.write({
              type: "data-classify",
              data: { intent, confidence, path: pathLabel[intent] },
            });

            const result = streamText({
              model: geminiModel(allowGenerate ? "pro" : "flash"),
              system,
              messages: await convertToModelMessages(messagesToSend),
              tools,
              stopWhen: stepCountIs(allowGenerate ? 6 : 8),
            });
            writer.merge(result.toUIMessageStream());
          },
          onFinish: async ({ responseMessage }) => {
            try {
              const toolsUsed = (responseMessage?.parts ?? [])
                .filter((p) => typeof p.type === "string" && p.type.startsWith("tool-"))
                .map((p) => (p.type as string).slice(5));

              if (lastUser) {
                await supabase.from("agent_messages").insert({
                  agent_id: agentId,
                  user_id: userId,
                  thread_id: threadId,
                  role: "user",
                  content: lastUserText,
                  intent_classification: intent,
                  tool_calls: JSON.parse(JSON.stringify(lastUser.parts ?? [])),
                  mentioned_project_id: mentionedProjectId,
                });
              }
              if (responseMessage) {
                await supabase.from("agent_messages").insert({
                  agent_id: agentId,
                  user_id: userId,
                  thread_id: threadId,
                  role: "assistant",
                  content: textOf(responseMessage),
                  intent_classification: intent,
                  reasoning_chain: JSON.parse(
                    JSON.stringify({ intent, confidence, tools: toolsUsed }),
                  ),
                  tools_used: toolsUsed,
                  tool_calls: JSON.parse(JSON.stringify(responseMessage.parts ?? [])),
                  mentioned_project_id: mentionedProjectId,
                });
              }
              if (threadId) {
                await supabase
                  .from("agent_threads")
                  .update({ updated_at: new Date().toISOString() })
                  .eq("id", threadId)
                  .eq("user_id", userId);
              }

              // ---- Weighted credit deduction (Lovable-style complexity pricing). ----
              // Plain conversation is free; real actions and code generation cost more,
              // scaled by how many real tools actually ran this turn.
              const base: Record<IntentClass, number> = {
                conversation: 0,
                real_action: 1,
                code_generation: 3,
              };
              const usedGenerate = toolsUsed.includes("generate_website");
              const extraTools = toolsUsed.filter((t) => t !== "generate_website").length;
              const cost = Math.min(
                6,
                base[intent] + (usedGenerate ? 1 : 0) + Math.max(0, extraTools - 1),
              );
              if (cost > 0) {
                try {
                  const { supabaseAdmin } = await import(
                    "@/integrations/supabase/client.server"
                  );
                  const { data: cr } = await supabaseAdmin
                    .from("credits")
                    .select("balance")
                    .eq("user_id", userId)
                    .maybeSingle();
                  const balance = cr?.balance ?? 0;
                  const spend = Math.min(cost, balance);
                  if (spend > 0) {
                    await supabaseAdmin
                      .from("credits")
                      .update({ balance: balance - spend })
                      .eq("user_id", userId);
                    await supabaseAdmin.from("credit_ledger").insert({
                      user_id: userId,
                      delta: -spend,
                      reason: `Superagent · ${pathLabel[intent].replace(/^\S+\s/, "")}`,
                    });
                  }
                } catch (e) {
                  console.error("agent-chat credit deduction error", e);
                }
              }
            } catch (e) {
              console.error("agent-chat persist error", e);
            }
          },
        });

        return createUIMessageStreamResponse({ stream });
      },
    },
  },
});
