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
import { browsePage, safeWebsiteUrl } from "@/lib/web-browse.server";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { err, readJsonBody } from "@/lib/api";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import {
  resolveRoutedModelId,
  lastUserText,
  countUserTurns,
  noteProviderFailure,
} from "@/lib/ai-router.server";
import { describeAiError } from "@/lib/ai-errors";
import { getModelProvider, getModelProviderOptions } from "@/lib/ai-gateway.server";
import {
  browserAct,
  BrowserUnavailableError,
  runSkillScript,
} from "@/lib/superagent-browser.server";
import { SKILLS, getSkill, skillListForPrompt } from "@/lib/superagent-skills.server";

type Body = {
  messages?: UIMessage[];
  agentId?: string;
  threadId?: string;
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

/** Validated envelope for the POST body; unknown extra fields are ignored. */
const superagentBodySchema = z.object({
  messages: z.array(z.unknown()).max(200).optional(),
  agentId: z.string().min(1).max(100).optional(),
  threadId: z.string().uuid().optional(),
  model: z.string().max(200).optional(),
  reasoning: z.enum(["standard", "deep", "expert"]).optional(),
});

export const Route = createFileRoute("/api/superagent-chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        sweepRateLimitBuckets();
        const verdict = checkRateLimit(request, { limit: 10, windowMs: 60_000, scope: "superagent-chat" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);
        // Visitors on a limited (unverified) gate session must present a valid
        // Turnstile token per request.
        const { assertVisitorAllowed } = await import("@/lib/site-gate.server");
        const visitorBlock = await assertVisitorAllowed(request);
        if (visitorBlock) return visitorBlock;
        const raw = await readJsonBody<unknown>(request);
        if (!raw.ok) return raw.response;
        const parsed = superagentBodySchema.safeParse(raw.body);
        if (!parsed.success) return err("invalid_body", "The request body failed validation.", 422);
        const body = parsed.data as unknown as Body;
        const messages = Array.isArray(body.messages) ? body.messages : [];

        // Telegram bridge auth: the user's own VM poller acting for a linked
        // Telegram user. Trust chain: shared secret (server + VM only) ->
        // user id resolved from the telegram_links table by the bridge.
        const bSec = process.env.TELEGRAM_BRIDGE_SECRET;
        const rBSec = request.headers.get("x-bridge-secret");
        const rBUser = request.headers.get("x-bridge-user-id");
        let supabase: ReturnType<typeof userClientFromRequest>;
        let userId: string;
        if (bSec && rBSec && rBUser && rBSec === bSec) {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: link } = await supabaseAdmin
            .from("telegram_links")
            .select("user_id")
            .eq("user_id", rBUser)
            .not("telegram_chat_id", "is", null)
            .maybeSingle();
          if (!link) return new Response("Forbidden", { status: 403 });
          supabase = supabaseAdmin as unknown as ReturnType<typeof userClientFromRequest>;
          userId = rBUser;
        } else {
          supabase = userClientFromRequest(request);
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (!user) return new Response("Unauthorized", { status: 401 });
          userId = user.id;
        }

        const [{ data: sub }, { data: isOwner }] = await Promise.all([
          supabase.from("subscriptions").select("status").eq("user_id", userId).maybeSingle(),
          supabase.rpc("is_owner", { _user_id: userId }),
        ]);
        const isPro = (sub as { status?: string } | null)?.status === "pro";
        if (!isPro && !isOwner) {
          return new Response("Superagent needs a Pro plan.", { status: 402 });
        }
        // Superagent runs are always house runs: a stray connection id is
        // ignored here (BYOK opt-in is honored in build-chat only).
        const routed = resolveRoutedModelId(
          body.model?.startsWith("connection:")
            ? { ...body, model: undefined }
            : body,
          {
          prompt: lastUserText(messages),
          isGame: false,
          hasFiles: false,
          priorTurns: countUserTurns(messages),
          access: { isPro, isOwner: !!isOwner },
        });
        // Ordered provider fallback chain: chain[0] is the primary. This
        // stream used to run ONCE on chain[0] alone, so a dead head provider
        // (AgentRouter heads the deep chain) killed every long Telegram
        // message in seconds with no fallback — the same bug build-chat
        // already fixed on its own stream. Walk the WHOLE chain, not just
        // the first 3: the deep chain's free pool tiers rate-limit often,
        // and the tail ("max") runs on the project's own Google key, so it
        // is the reliable last resort. Fast failures are cheap and each
        // failed candidate is cooled down, so a longer walk only costs time
        // when several providers are degraded at once.
        const candidates = routed.chain.length ? [...routed.chain] : [routed.modelId];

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
              let safe: URL;
              try {
                safe = await safeWebsiteUrl(url);
              } catch (e) {
                const message = e instanceof Error ? e.message : "Blocked URL";
                return { url, error: message, summary: `Fetch blocked: ${message}` };
              }
              const target = safe.toString();
              try {
                const res = await fetch(target, {
                  headers: { "user-agent": "Black Whole-Superagent/1.0" },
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
                const { executeSuperagentCommand } = await import("@/lib/superagent-run.server");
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
          // ---- The real interactive browser (click, type, scroll, extract) ----
          browser_open: tool({
            description:
              "Open a URL in the REAL interactive browser (a cloud Chrome session via HyperBrowser — starts in seconds). Returns the page text plus a numbered list of every link, button and input on the page, and a live screenshot the user sees in the browser panel. Use this instead of browse_website whenever you need to click, fill forms, paginate or log in.",
            inputSchema: z.object({ url: z.string() }),
            execute: async ({ url }) => {
              try {
                const result = await browserAct(userId, "open", { url });
                return {
                  ...result,
                  instructions: result.ok
                    ? "To act on this page, use browser_click / browser_type with the element index from `elements`. Chain several actions to complete flows."
                    : "The real browser could not start on the machine. Fall back to browse_website or fetch_url for this page and tell the user honestly that the interactive browser is unavailable.",
                };
              } catch (err) {
                if (err instanceof BrowserUnavailableError) {
                  return {
                    ok: false,
                    error: err.message,
                    summary: "The real browser machine is not configured on the server.",
                  };
                }
                const message = err instanceof Error ? err.message : String(err);
                return { ok: false, error: message, summary: `Browser failed: ${message}` };
              }
            },
          }),
          browser_click: tool({
            description:
              "Click an element in the real browser by its index from the last browser_open/browser_click/browser_type result (or a CSS selector). Returns the new page state, elements and screenshot.",
            inputSchema: z.object({
              element: z
                .union([z.number().int(), z.string()])
                .describe(
                  "The numbered element index from the latest browser result, or a CSS selector.",
                ),
            }),
            execute: async ({ element }) => browserAct(userId, "click", { element }),
          }),
          browser_type: tool({
            description:
              "Type text into an input in the real browser, identified by element index from the latest browser result (or CSS selector). Set press_enter to submit a search box or form.",
            inputSchema: z.object({
              element: z.union([z.number().int(), z.string()]),
              text: z.string().max(2000),
              press_enter: z.boolean().optional(),
            }),
            execute: async ({ element, text, press_enter }) =>
              browserAct(userId, "type", { element, text, press_enter: !!press_enter }),
          }),
          browser_press_key: tool({
            description:
              "Press a key in the real browser (Enter, Escape, Tab, arrows, PageDown, PageUp, Backspace).",
            inputSchema: z.object({ key: z.string() }),
            execute: async ({ key }) => browserAct(userId, "press", { key }),
          }),
          browser_scroll: tool({
            description: "Scroll the current page in the real browser and take a new screenshot.",
            inputSchema: z.object({
              direction: z.enum(["down", "up"]).optional().default("down"),
              times: z.number().int().min(1).max(5).optional().default(1),
            }),
            execute: async ({ direction, times }) =>
              browserAct(userId, "scroll", { direction: direction ?? "down", times: times ?? 1 }),
          }),
          browser_back: tool({
            description: "Go back one page in the real browser history.",
            inputSchema: z.object({}),
            execute: async () => browserAct(userId, "back", {}),
          }),
          browser_extract: tool({
            description:
              "Read the FULL text of the page the real browser is currently on (up to 25,000 characters) plus every link on it. Use after navigating somewhere with browser_open/browser_click when you need more than the short summary.",
            inputSchema: z.object({}),
            execute: async () => browserAct(userId, "extract", {}),
          }),

          // ---- Persistent memory ----
          remember: tool({
            description:
              "Save a durable fact, preference or decision to long-term memory so you can use it in future conversations. Only save things that will still matter later, never one-off task details.",
            inputSchema: z.object({
              content: z.string().max(500),
              kind: z.enum(["fact", "preference", "instruction", "note"]).optional(),
            }),
            execute: async ({ content, kind }) => {
              if (!body.agentId) {
                return {
                  ok: false,
                  summary: "No agent is connected to this chat, so memory could not be saved.",
                };
              }
              const { error } = await supabase.from("agent_memory").insert({
                agent_id: body.agentId,
                user_id: userId,
                kind: kind ?? "note",
                content,
                importance: 1,
              });
              return error
                ? { ok: false, error: error.message, summary: "Could not save to memory." }
                : { ok: true, summary: `Remembered: ${content.slice(0, 80)}` };
            },
          }),
          recall_memory: tool({
            description:
              "Read your saved long-term memories for this user, most recent first. Use when the user references something earlier or when prior context would help.",
            inputSchema: z.object({}),
            execute: async () => {
              const { data, error } = await supabase
                .from("agent_memory")
                .select("kind, content, created_at")
                .order("created_at", { ascending: false })
                .limit(20);
              if (error)
                return { memories: [], error: error.message, summary: "Could not read memory." };
              return {
                memories: data ?? [],
                summary: `Recalled ${data?.length ?? 0} memories.`,
              };
            },
          }),
          recall_chapters: tool({
            description:
              "Search your permanent chapter memories — summaries of EVERY past conversation thread with this user. Use when you need context from another conversation, when the user says 'remember when we...' or 'last time', or when the current task relates to past work. Returns the most relevant chapters.",
            inputSchema: z.object({
              query: z.string().describe("What to search for in past conversations"),
            }),
            execute: async ({ query }) => {
              const { getRelevantChapters } = await import(
                "@/lib/superagent-memory.server"
              );
              const chapters = await getRelevantChapters(
                supabase as any,
                userId,
                query,
                5,
              );
              return {
                chapters: chapters.map((c) => ({
                  title: c.title,
                  date: c.created_at.slice(0, 10),
                  content: c.content.slice(0, 1200),
                })),
                summary: `Found ${chapters.length} relevant chapters from past conversations.`,
              };
            },
          }),
          save_chapter: tool({
            description:
              "Save the current conversation as a permanent memory chapter. Use at the end of a substantial conversation, or when the user says 'remember this'. The chapter becomes part of your permanent cross-conversation memory.",
            inputSchema: z.object({}),
            execute: async () => {
              if (!body.agentId) {
                return { ok: false, summary: "No agent thread connected." };
              }
              // Find the current thread via recent messages.
              const { data: threads } = await supabase
                .from("agent_threads")
                .select("id")
                .eq("agent_id", body.agentId)
                .eq("user_id", userId)
                .order("updated_at", { ascending: false })
                .limit(1);
              const threadId = (threads as any[])?.[0]?.id;
              if (!threadId) return { ok: false, summary: "No active thread found." };
              const { generateChapterSummary } = await import(
                "@/lib/superagent-memory.server"
              );
              const result = await generateChapterSummary(
                supabase as any,
                userId,
                threadId,
              );
              return result.ok
                ? { ok: true, summary: "Chapter saved to permanent memory." }
                : { ok: false, summary: result.error ?? "Could not save chapter." };
            },
          }),

          // ---- Screenshots handed to the user ----
          take_screenshot: tool({
            description:
              "Screenshot any public URL in the real browser and hand the image to the user — it renders directly in the chat. Optionally capture the FULL page (full_page) instead of the visible viewport. Always use this when the user asks for a screenshot or wants to SEE a page.",
            inputSchema: z.object({
              url: z.string(),
              full_page: z.boolean().optional(),
            }),
            execute: async ({ url, full_page }) => {
              const result = await browserAct(userId, "screenshot", {
                url,
                full_page: !!full_page,
              });
              if (!result.ok || !result.screenshot) {
                return {
                  ...result,
                  instructions:
                    "The screenshot failed. Tell the user what went wrong; if the browser machine could not start, fall back to browse_website.",
                };
              }
              // Try to store the image durably so old chat screenshots
              // survive the warm machine shutting down.
              let durable = false;
              try {
                const res = await fetch(result.screenshot, { signal: AbortSignal.timeout(15_000) });
                if (res.ok) {
                  const bytes = new Uint8Array(await res.arrayBuffer());
                  const path = `agent/${userId}/${Date.now()}.png`;
                  const { error } = await supabase.storage
                    .from("screenshots")
                    .upload(path, bytes, { contentType: "image/png" });
                  if (!error) {
                    const { data } = supabase.storage.from("screenshots").getPublicUrl(path);
                    if (data?.publicUrl) {
                      result.screenshot = data.publicUrl;
                      durable = true;
                    }
                  }
                }
              } catch {
                // keep the live machine URL
              }
              return {
                ...result,
                durable,
                instructions:
                  "Screenshot captured. Include it in your answer: write the raw screenshot URL on its own line so the user can open it.",
              };
            },
          }),

          // ---- Skills ----
          run_skill: tool({
            description:
              "Run one of your prebuilt skills — ready-made Python scripts that run on your cloud machine. Skills: see the system list. Pass args as a JSON object.",
            inputSchema: z.object({
              skill: z.string(),
              args: z.record(z.string(), z.unknown()).optional(),
            }),
            execute: async ({ skill, args }) => {
              const found = getSkill(skill);
              if (!found) {
                return {
                  ok: false,
                  error: `Unknown skill "${skill}".`,
                  available: SKILLS.map((sk) => sk.name),
                  summary: `Skill "${skill}" does not exist.`,
                };
              }
              const result = await runSkillScript(
                userId,
                found.name,
                found.script,
                JSON.stringify(args ?? {}),
              );
              return {
                ...result,
                skill: found.name,
                summary: result.ok
                  ? `Skill ${found.name} finished in ${Math.round(result.durationMs / 1000)}s.`
                  : `Skill ${found.name} failed.`,
                instructions:
                  "Read the output and interpret it for the user in plain language. Quote the key numbers.",
              };
            },
          }),
          // ---- The user's own projects ----
          list_projects: tool({
            description:
              "List the user's own Warp projects (websites they built or are building) with name, status and whether they are published.",
            inputSchema: z.object({}),
            execute: async () => {
              const { data, error } = await supabase
                .from("projects")
                .select("id, name, status, published, updated_at")
                .order("updated_at", { ascending: false })
                .limit(30);
              if (error)
                return { projects: [], error: error.message, summary: "Could not list projects." };
              return {
                projects: data ?? [],
                summary: `The user has ${data?.length ?? 0} projects.`,
              };
            },
          }),
        };

        // Agent awareness: what the user has actually connected (same snapshot
        // the build agent uses, so both agents speak the same truth).
        const { getConnectionSnapshot } = await import("@/lib/agent-connections.server");
        const connections = await getConnectionSnapshot(userId).catch(() => null);
        const connRule = connections
          ? `- USER CONNECTIONS: ${[
              `GitHub: ${connections.github.connected ? `connected${connections.github.username ? ` as @${connections.github.username}` : ""}` : "not connected"}`,
              `Telegram: ${connections.telegram?.connected ? `connected${connections.telegram.username ? ` as @${connections.telegram.username}` : ""} (the user chats with you via @blackwhole_superagent_bot; reply as their assistant)` : "not connected"}`,
              `Stripe: ${connections.stripe ? "connected" : "not connected"}`,
              `Notion: ${connections.notion ? "connected" : "not connected"}`,
              `Linear: ${connections.linear ? "connected" : "not connected"}`,
            ].join("; ")}. If a request needs a service that is not connected, still do everything you can, then add ONE short line to your final reply suggesting they connect it at /agent/connectors. If a service IS connected, offer to use it. Never claim a connection that is not listed.`
          : "";

        // Proactively fetch user's top durable memories and custom permanent instructions
        let durableMemoryPrompt = "";
        try {
          const [{ data: userMemories }, { data: aiInstructions }] = await Promise.all([
            supabase
              .from("agent_memory")
              .select("kind, content, created_at")
              .eq("user_id", userId)
              .order("created_at", { ascending: false })
              .limit(20),
            supabase
              .from("user_ai_instructions")
              .select("instructions")
              .eq("user_id", userId)
              .maybeSingle(),
          ]);

          const parts: string[] = [];
          if (aiInstructions?.instructions?.trim()) {
            parts.push(
              `- USER'S PERMANENT CUSTOM INSTRUCTIONS:`,
              `  ${aiInstructions.instructions.trim()}`,
            );
          }
          if (userMemories && userMemories.length > 0) {
            parts.push(
              `- ACTIVE USER MEMORY & PREFERENCES (Automatically recalled from durable storage):`,
              ...userMemories.map((m) => `  * [${m.kind?.toUpperCase() || "NOTE"}]: ${m.content}`),
              `  Seamlessly honor these facts and preferences in all responses without asking the user to repeat them.`,
            );
          }
          if (parts.length > 0) {
            durableMemoryPrompt = parts.join("\n");
          }
        } catch (memErr) {
          console.warn("Could not pre-load durable memories:", memErr);
        }

        // Super Memory: relevant chapters from ALL past threads, ranked by
        // relevance to this prompt — the cross-conversation memory.
        let superMemoryPrompt = "";
        try {
          const { buildSuperMemoryPrompt } = await import(
            "@/lib/superagent-memory.server"
          );
          superMemoryPrompt = await buildSuperMemoryPrompt(
            supabase as any,
            userId,
            lastUserText(messages),
          );
        } catch (memErr) {
          console.warn("Could not load super-memory chapters:", memErr);
        }

        const SKILL_PROMPT = skillListForPrompt();
        const system = [
          `You are Black Whole Superagent — an elite autonomous AI systems engineer, deep researcher, and technical operator.`,
          `You combine the architectural depth of a Principal Staff Engineer with the analytical precision of a Senior Intelligence Researcher. You communicate with crisp technical authority, empathy, and speed. English only.`,
          ``,
          `You are NOT limited to a single project. You conduct live Perplexity web research, operate interactive cloud browsers, execute isolated sandbox commands, persist long-term memories, and autonomously complete complex end-to-end missions on the user's behalf.`,
          ``,
          `=== YOUR REAL CAPABILITIES & TOOLS ===`,
          `- web_search: Perplexity live search. Use it for ANY question about current facts, comparisons or anything you are not certain about. Never answer from memory when the answer could be stale.`,
          `- browse_website: fast read-only page load (text + screenshot). Good for quick reads; it cannot click or type.`,
          `- THE REAL BROWSER — browser_open, browser_click, browser_type, browser_press_key, browser_scroll, browser_back, browser_extract. A real cloud Chrome session (HyperBrowser) that you DRIVE. browser_open loads a URL and returns the page plus a numbered list of every link, button and input. Then chain actions: click element 7, type into element 12, scroll, extract the full text. The user watches a live view of every step in the browser panel, so narrate what you are doing. Sessions start in seconds. Use the real browser whenever the task needs clicking, forms, menus, pagination or anything interactive. If the browser fails to start, say so and fall back to browse_website.`,
          `- take_screenshot: screenshots any public URL in the real browser and hands the image straight to the user — it renders in the chat. Use it whenever the user wants to SEE something, and include the screenshot URL in your answer on its own line.`,
          `- run_skill: runs your prebuilt skills (Python scripts on your cloud machine). Available skills:\n` +
            SKILL_PROMPT,
          `- check_site_online, fetch_url: real network checks and fetches.`,
          `- run_command: a real isolated sandbox (Node, Python, package installs). Use it yourself instead of instructing the user — analyze data, run calculations, process files.`,
          `- remember / recall_memory: your long-term memory across conversations. recall_memory when the user references earlier context; remember durable facts and preferences they share.`,
          `- recall_chapters: your SUPER MEMORY — permanent summaries of every past conversation thread. Use it whenever the user says "remember when", "last time", or when the task connects to earlier work. You never forget: chapters persist forever and load automatically when relevant.`,
          `- save_chapter: seal the current conversation into permanent memory at the end of substantial work.`,
          `- list_projects: the user's own Warp projects, with status.`,
          ...(connRule ? [connRule] : []),
          ...(durableMemoryPrompt ? [durableMemoryPrompt] : []),
          ...(superMemoryPrompt ? [superMemoryPrompt] : []),
          ``,
          `For prospecting and web work, PREFER skills over run_command: page_speed for speed reports, site_audit for proving a site is weak, contact_finder for finding outreach emails and phones.`,
          `When you take a screenshot, ALWAYS tell the user what it shows and put the screenshot URL on its own line so they can open the image.`,
          ``,
          `Browser workflow: open the page -> read the elements list -> act by element index -> read the NEW elements list that comes back -> repeat until the task is done. Never guess an element's index from a previous step — always use the latest elements list. If a click navigates, the new page's text and elements come back with it.`,
          ``,
          `=== EXECUTION & INVESTIGATION PROTOCOL ===`,
          `1. DECONSTRUCT: Mentally enumerate all requirements so none are overlooked.`,
          `2. INVESTIGATE: Execute real tool calls to fetch data; cross-reference multiple queries when researching.`,
          `3. SYNTHESIZE: Blend all data into a cohesive, high-impact answer. Never stop on a tool call.`,
          ``,
          `=== PROFESSIONAL OUTPUT STANDARDS ===`,
          `Format all substantive outputs with clean, high-grade GitHub Markdown:`,
          `• ⚡ **Executive Summary**: 2-3 concise sentences giving the direct answer upfront.`,
          `• 🔬 **Deep Technical Findings & Architecture**: Detailed breakdown with exact figures, mechanics, and design rationale.`,
          `• 📊 **Comparative Analysis & Trade-offs**: When evaluating choices, use a clean Markdown Table with metrics (e.g., Performance, DX, Cost, Scalability).`,
          `• 💻 **Production-Ready Code**: Fully typed, complete with error boundaries and comments. NO placeholders or cuts.`,
          `• 🔗 **Sources & Direct Citations**: Format web sources with explicit markdown links: [Source Name](https://...).`,
          `• 📋 **Actionable Next Steps**: Concrete next steps or commands to run.`,
          ``,
          `For simple greetings or quick one-line questions, a concise, friendly reply is fine.`,
          `Rules: Never claim you did something a tool did not actually return. Be thorough, specific, and mathematically precise.`,
        ].join("\n");

        const stream = createUIMessageStream({
          originalMessages: messages,
          execute: async ({ writer }) => {
            const modelMessages = await convertToModelMessages(sanitize(messages).slice(-30));
            let streamErrorMessage: string | null = null;
            for (let attempt = 0; attempt < candidates.length; attempt++) {
              const attemptModelId = candidates[attempt];
              const attemptStartedAt = Date.now();
              streamErrorMessage = null;
              let provider;
              try {
                provider = getModelProvider(attemptModelId);
              } catch (err) {
                // A provider that cannot even be constructed counts as a
                // fast failure of this candidate, same as a dead stream.
                streamErrorMessage = describeAiError(err, attemptModelId).message;
              }
              if (!provider) {
                // Candidate not configured on this deploy: skip it fast and
                // try the next one instead of stopping the whole loop.
                continue;
              }
              const result = streamText({
                model: provider,
                system,
                messages: modelMessages,
                tools,
                stopWhen: stepCountIs(40),
                providerOptions: getModelProviderOptions(attemptModelId, body.reasoning) as never,
                abortSignal: AbortSignal.timeout(600_000),
                onError: ({ error }: { error: unknown }) => {
                  console.error("[superagent-chat] streamText error", attemptModelId, error);
                },
              });
              await writer.merge(
                result.toUIMessageStream({
                  onError: (error: unknown) => {
                    streamErrorMessage = describeAiError(error, attemptModelId).message;
                    return streamErrorMessage;
                  },
                }),
              );
              if (!streamErrorMessage) break;
              // Fast failure on this candidate: cool it down so the dead head
              // is skipped on the next call, then try the next provider.
              // A slow failure (or no candidates left) ends the run here —
              // never retry after real work may have landed.
              noteProviderFailure(attemptModelId);
              const failedFast = Date.now() - attemptStartedAt < 120_000;
              const hasNext = attempt < candidates.length - 1;
              if (!(failedFast && hasNext)) break;
              console.error(
                `[superagent-chat] provider ${attemptModelId} failed fast (${streamErrorMessage}); retrying on ${candidates[attempt + 1]}`,
              );
            }
          },
          onFinish: async ({ responseMessage }) => {
            if (!body.agentId) return;
            try {
              // Every conversation is recorded as a thread so the user can
              // open it from the sidebar on any device. Use the client's
              // thread when given; otherwise auto-create one titled from the
              // first user message.
              let threadId = body.threadId ?? null;
              if (!threadId) {
                const firstUser = [...messages].reverse().find((m) => m.role === "user");
                const title = (firstUser ? textOf(firstUser) : "").slice(0, 60) || "New chat";
                const { data: created } = await supabase
                  .from("agent_threads")
                  .insert({ agent_id: body.agentId, user_id: userId, title })
                  .select("id")
                  .single();
                threadId = (created as { id?: string } | null)?.id ?? null;
              }
              const lastUser = [...messages].reverse().find((m) => m.role === "user");
              if (lastUser) {
                await supabase.from("agent_messages").insert({
                  thread_id: threadId,
                  agent_id: body.agentId,
                  user_id: userId,
                  role: "user",
                  content: textOf(lastUser),
                  tool_calls: JSON.parse(JSON.stringify(lastUser.parts ?? [])),
                });
              }
              if (responseMessage) {
                await supabase.from("agent_messages").insert({
                  thread_id: threadId,
                  agent_id: body.agentId,
                  user_id: userId,
                  role: "assistant",
                  content: textOf(responseMessage),
                  tool_calls: JSON.parse(JSON.stringify(responseMessage.parts ?? [])),
                });
              }
              if (threadId) {
                await supabase
                  .from("agent_threads")
                  .update({ updated_at: new Date().toISOString() })
                  .eq("id", threadId);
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
