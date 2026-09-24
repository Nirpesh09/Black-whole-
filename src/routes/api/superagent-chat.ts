// Superagent chat — the feeling, thinking, executing agent.
//
// Same real streaming engine as the workspace agent, but not scoped to a
// project: live Perplexity search, a real browser (page load + screenshot)
// whose output drives the split-screen browser panel, real HTTP fetches and
// real commands inside an isolated disposable sandbox.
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
import { checkSiteOnline } from "@/lib/agent-ai.server";
import { browsePage } from "@/lib/web-browse.server";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { resolveAllowedModel } from "@/lib/ai-models";
import { getModelProvider, getModelProviderOptions } from "@/lib/ai-gateway.server";

type Body = {
  messages?: UIMessage[];
  agentId?: string;
  model?: string;
  reasoning?: "standard" | "deep" | "expert";
};

function textOf(message: UIMessage): string {
  return (message.parts ?? [])
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join("\n")
    .trim();
}

/** Unfinished tool calls from an interrupted run break every later request. */
function sanitize(messages: UIMessage[]): UIMessage[] {
  return messages
    .map((message) => ({
      ...message,
      parts: (message.parts ?? []).filter((part) => {
        if (!part.type?.startsWith("tool-")) return true;
        const state = (part as { state?: string }).state;
        return state === "output-available" || state === "output-error";
      }),
    }))
    .filter((message) =>
      (message.parts ?? []).some(
        (part) =>
          (part.type === "text" && part.text.trim().length > 0) ||
          part.type === "reasoning" ||
          part.type.startsWith("tool-"),
      ),
    );
}

export const Route = createFileRoute("/api/superagent-chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json()) as Body;
        const messages = Array.isArray(body.messages) ? body.messages : [];

        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return new Response("Unauthorized", { status: 401 });
        const userId = user.id;

        const [{ data: sub }, { data: isOwner }] = await Promise.all([
          supabase.from("subscriptions").select("status").eq("user_id", userId).maybeSingle(),
          supabase.rpc("is_owner", { _user_id: userId }),
        ]);
        const isPro = (sub as { status?: string } | null)?.status === "pro";
        if (!isPro && !isOwner) {
          return new Response("Superagent needs a Pro plan.", { status: 402 });
        }
        const modelId = resolveAllowedModel(body.model, { isPro, isOwner: !!isOwner });

        const tools: ToolSet = {
          web_search: tool({
            description:
              "Search the live web with Perplexity. Use for anything current, factual or comparative. Returns real sources with URLs.",
            inputSchema: z.object({ query: z.string() }),
            execute: async ({ query }) => {
              const { researchWeb } = await import("@/lib/research.server");
              const research = await researchWeb(query, 6, "perplexity");
              if (research.error) {
                return { query, error: research.error, results: [], summary: research.error };
              }
              return {
                query,
                provider: research.provider,
                answer: research.answer,
                results: research.results,
                summary: `Searched "${query}" — ${research.results.length} sources via ${research.provider}.`,
              };
            },
          }),
          browse_website: tool({
            description:
              "Open a page in the real browser: load it, read its visible text and capture a live screenshot. The user watches this in the browser panel beside the chat.",
            inputSchema: z.object({ url: z.string() }),
            execute: async ({ url }) => browsePage(url),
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
          fetch_url: tool({
            description: "Fetch the raw content of a URL (HTML, JSON, text). Real HTTP request.",
            inputSchema: z.object({ url: z.string() }),
            execute: async ({ url }) => {
              const target = /^https?:\/\//i.test(url) ? url : `https://${url}`;
              try {
                const res = await fetch(target, {
                  headers: { "user-agent": "Black Hole-Superagent/1.0" },
                  signal: AbortSignal.timeout(10_000),
                });
                const raw = await res.text();
                return {
                  url: target,
                  status: res.status,
                  content: raw.slice(0, 120_000),
                  summary: `Fetched ${target} — HTTP ${res.status}.`,
                };
              } catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                return { url: target, error: message, summary: `Could not fetch ${target}.` };
              }
            },
          }),
          run_command: tool({
            description:
              "Run a real shell command inside a private isolated sandbox (Node, Python, package installs). Never ask the user to run commands themselves.",
            inputSchema: z.object({ command: z.string() }),
            execute: async ({ command }) => {
              try {
                const { executeSuperagentCommand } = await import(
                  "@/lib/superagent-run.server"
                );
                const result = await executeSuperagentCommand(userId, command);
                return {
                  ...result,
                  summary: `Ran \`${command}\` — exit ${result.exitCode} in ${Math.round(
                    result.durationMs / 1000,
                  )}s.`,
                };
              } catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                return { command, error: message, summary: message };
              }
            },
          }),
        };

        const system = [
          `You are Black Hole Superagent — a warm, direct operator who feels, thinks out loud briefly, and then actually does the work. English only.`,
          `You are NOT limited to one project. You research, browse, verify and run commands on the user's behalf.`,
          ``,
          `Your real tools:`,
          `- web_search: Perplexity live search. Use it for ANY question about current facts, comparisons or anything you are not certain about. Never answer from memory when the answer could be stale.`,
          `- browse_website: opens the page in a real browser. The user sees exactly what you opened in the browser panel next to the chat, so narrate what you are about to open and what you actually saw.`,
          `- check_site_online, fetch_url: real network checks and fetches.`,
          `- run_command: a real isolated sandbox. Use it yourself instead of instructing the user.`,
          ``,
          `How to work:`,
          `1. Read the WHOLE request and list for yourself every separate thing the user asked for. Multi-part requests must be fully completed — never stop after the first part.`,
          `2. Use as many tool calls as needed (search several angles, open multiple sources, verify) until every part is answered.`,
          `3. ALWAYS finish with a complete written answer — never end on a tool call. Structure it in markdown:`,
          `   - **Summary**: 2-4 sentences directly answering the request.`,
          `   - **Details**: one section per part of the request, with the concrete findings, numbers, steps or results.`,
          `   - **Sources**: the URLs you actually opened (if any).`,
          `   - **Next steps**: 1-3 useful suggestions.`,
          `For simple greetings or one-line questions, a short direct reply is fine.`,
          ``,
          `Rules: never claim you did something a tool did not actually return. Be thorough, specific and human.`,
        ].join("\n");

        const stream = createUIMessageStream({
          originalMessages: messages,
          execute: async ({ writer }) => {
            const result = streamText({
              model: getModelProvider(modelId),
              system,
              messages: await convertToModelMessages(sanitize(messages).slice(-30)),
              tools,
              stopWhen: stepCountIs(24),
              providerOptions: getModelProviderOptions(modelId, body.reasoning),
            });
            writer.merge(result.toUIMessageStream());
          },
          onFinish: async ({ responseMessage }) => {
            if (!body.agentId) return;
            try {
              const lastUser = [...messages].reverse().find((m) => m.role === "user");
              if (lastUser) {
                await supabase.from("agent_messages").insert({
                  agent_id: body.agentId,
                  user_id: userId,
                  role: "user",
                  content: textOf(lastUser),
                  tool_calls: JSON.parse(JSON.stringify(lastUser.parts ?? [])),
                });
              }
              if (responseMessage) {
                await supabase.from("agent_messages").insert({
                  agent_id: body.agentId,
                  user_id: userId,
                  role: "assistant",
                  content: textOf(responseMessage),
                  tool_calls: JSON.parse(JSON.stringify(responseMessage.parts ?? [])),
                });
              }
            } catch (e) {
              console.error("superagent-chat persist error", e);
            }
          },
        });

        return createUIMessageStreamResponse({ stream });
      },
    },
  },
});
