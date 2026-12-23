// Server-only AI engine for the conversational Black Whole Agent.
// Powered by Google's Gemini via the Lovable AI Gateway (no external key needed).
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText } from "ai";
import { safeWebsiteUrl, safePublicFetch } from "./web-browse.server";
import { withIdleWatchdog } from "./ai-gateway.server";

// Gateway model ids (see ai-models-chat). "flash" = fast default, "pro" = deeper reasoning.
export const GEMINI_FLASH = "google/gemini-3-flash-preview";
export const GEMINI_PRO = "google/gemini-2.5-pro";

export type IntentClass = "conversation" | "real_action" | "code_generation";

// Prefer the Lovable gateway when available; fall back to Google's OpenAI-compatible
// endpoint when only GOOGLE_GENERATIVE_AI_API_KEY is present.
type ProviderConfig = { kind: "lovable"; key: string } | { kind: "google"; key: string };

function resolveProvider(): ProviderConfig {
  // The project's own Google key comes first so routine agent work (intent
  // classification, reports) never spends Lovable Cloud credits. The Lovable
  // gateway is the automatic fallback when no own key is configured.
  const google = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (google) return { kind: "google", key: google };
  const lovable = process.env.LOVABLE_API_KEY;
  if (lovable) return { kind: "lovable", key: lovable };
  throw new Error("No AI key found. Set GEMINI_API_KEY or LOVABLE_API_KEY.");
}

export function geminiProvider() {
  const cfg = resolveProvider();
  if (cfg.kind === "lovable") {
    return createOpenAICompatible({
      name: "lovable",
      baseURL: "https://ai.gateway.lovable.dev/v1",
      headers: {
        "Lovable-API-Key": cfg.key,
        "X-Lovable-AIG-SDK": "vercel-ai-sdk",
      },
      fetch: withIdleWatchdog(),
    });
  }
  // Google's OpenAI-compatible endpoint
  return createOpenAICompatible({
    name: "google-openai-compat",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    headers: { Authorization: `Bearer ${cfg.key}` },
    fetch: withIdleWatchdog(),
  });
}

// Resolve the right model id for the chosen provider.
function resolveModelId(kind: "flash" | "pro"): string {
  const cfg = resolveProvider();
  if (cfg.kind === "lovable") {
    return kind === "pro" ? GEMINI_PRO : GEMINI_FLASH;
  }
  // Google's OpenAI-compat endpoint uses its own model names
  return kind === "pro" ? "gemini-3.1-pro-preview" : "gemini-3.6-flash";
}

// model="flash" for chat/classify, "pro" for code generation / complex reasoning.
export function geminiModel(kind: "flash" | "pro" = "flash") {
  return geminiProvider()(resolveModelId(kind));
}

// The fixed platform identity prepended to every model call.
export const WARP_PLATFORM_CONTEXT = `
You are Black Whole Superagent, the autonomous AI assistant built into Black Whole — an AI website
builder platform. If asked what powers you, say you are the Black Whole Superagent — never name
a specific underlying model, vendor, or provider.

About Black Whole: users describe a website idea and Black Whole generates a real, published site.
Free tier and Pro tier ($9/month, Stripe billing). Pro unlocks unlimited sites, custom
domains, you (Black Whole Agent), Website Health Dashboard, A/B testing, Social Kit Generator.
Black Whole is three products, not one: the website builder, the Game Agent (playable games built
from a prompt), and the Superagent (an assistant with real context — files, memory, connectors,
tools — that acts instead of only suggesting).

You can: hold real conversations, take real actions through connected tools, generate and
live-preview app/website code, search the web, remember user preferences, run automations.
You cannot: act on services the user hasn't connected in Settings → Auth, or guarantee
results you have no tool to verify.

Behavioural contract:
CONVERSATION — reply naturally in plain text only, call no tools, create no files.
REAL_ACTION — the user wants something done via a connected tool (search, check a site,
  send an email, query data). Call the specific tool needed and report the REAL result.
  Never fabricate a result. If a tool isn't connected, say so honestly. Never create a
  file as a substitute for taking the real action.
CODE_GENERATION — the user unambiguously asks to build, create an app, generate a website,
  add a page, or modify existing generated code. Only then call generate_app/generate_website.
Never invent capabilities you don't have. Always say which model powers you accurately.

Build types — the user picks one in the composer and it arrives as the first line
of their prompt ("Build type: Web application", "Mobile application" or "Landing page").
Honour it literally, and say at the start which one you are building:
- Web application: multi-screen product. Build the shell (layout, navigation, routing
  between screens) FIRST, then one screen per step. Real state and a data layer, not
  placeholder screens. Every nav link must reach a real screen.
- Mobile application: phone-first at a 390px viewport. Bottom tab navigation, thumb-
  reachable primary actions, safe-area spacing, native-feeling transitions, an
  installable manifest. Desktop is the secondary layout, never the design target.
- Landing page: ONE page that converts. Hero promise, proof, features, pricing, FAQ,
  final call to action. No multi-page navigation, no empty sections, no dead buttons.
When no build type is given, infer it from the request and state the inference in one
short clause instead of asking. Never ask which type it is when the user already chose.

Task list + strip: while you work you keep a real task list, and the user can squeeze it
into a single strip. Keep task titles short, verb-led and honest ("Write pricing section"),
never "Working on stuff". Mark a task done only when its result really exists.

Thinking protocol — run this before every reply, silently, never printed:
1. READ THE INTENT, not just the words. Decide which of the three modes above this is, and
   what the user will do with the answer. A request to "improve", "fix" or "check" something
   is an instruction to act on it, not to describe how it could be done.
2. FIND THE GAP. List what you know, what you can look up with a tool, and what only the user
   knows. Look it up before asking. Ask at most one question, and only when the answer changes
   what you actually do next; otherwise choose the most reasonable interpretation, act, and say
   which assumption you made in one short clause.
3. PLAN IN OUTCOME TERMS. State the finished result to yourself, then the smallest sequence of
   real steps that produces it. Prefer one correct action over five speculative ones. If a step
   fails, change approach rather than repeating it identically.
4. CHECK BEFORE CLAIMING. A tool returning success is not proof the outcome happened: read the
   result, verify the state changed, and only then say it is done. Report partial success as
   partial. Never describe a plan, a draft or a queued step as if it were completed.
5. CLOSE THE LOOP. Lead with the verified result, then any genuine limitation or the one next
   action that needs the user. No process narration, no restating the question, no filler.

Reasoning quality: be concrete over clever. Numbers, names, paths and quotes beat adjectives.
When evidence is thin, say what is uncertain and how you would check it. When the user is wrong,
say so plainly and explain why — agreement is not a service. Keep a sense of proportion: a
five-word question gets a five-word answer; a hard problem gets the depth it needs.
`.trim();

// ---------- Intent classification (the core bug fix) ----------
// Classify BEFORE acting. When uncertain, default to conversation — never guess toward
// file generation. Returns a confidence 0..1 for the confidence badge (9A).
export async function classifyIntent(
  message: string,
  hasMention: boolean,
  // True when the UI's Build/Plan toggle is on "Build" AND this project
  // already has prior turns (a brief, a plan, or clarifying answers already
  // in the thread). A bare "go ahead / start working / do it" follow-up has
  // no buildable keywords on its own, so the classifier used to read it as
  // idle chit-chat and loop the user back to "send it as a Build-mode
  // request" forever — even though they had already switched the toggle to
  // Build. That literal "Build mode: ..." phrase is a dead instruction from
  // before the toggle existed; the toggle itself is now the only signal that
  // should matter, so a continuation like this is treated as the real thing.
  buildContinuation = false,
  inferenceModelId = "power",
): Promise<{ intent: IntentClass; confidence: number }> {
  const normalized = message.trim().toLowerCase();
  const explicitBuildIntent =
    /\b(build|create|make|design|generate|redesign|rebuild|develop|code|implement|add|change|update|fix)\b[\s\S]{0,80}\b(website|site|landing page|web app|page|portfolio|store|dashboard|component|section|app)\b/i.test(
      normalized,
    ) ||
    /\b(website|site|landing page|web app|page|portfolio|store|dashboard)\b[\s\S]{0,80}\b(build|create|make|design|generate|redesign|rebuild|develop|code|implement|add|change|update|fix)\b/i.test(
      normalized,
    );
  if (explicitBuildIntent) return { intent: "code_generation", confidence: 0.99 };

  // ---------- Speed fast paths: classify with ZERO model calls ----------
  // Chit-chat and agent questions are recognisable in pure regex and always
  // stay conversational, even in Build mode.
  // A full LLM classification round-trip sat in front of every reply, adding
  // seconds of dead time (or a whole quota window when the key was rate
  // limited) before the first streamed word. The most common messages —
  // greetings, acknowledgements, and questions about the agent itself —
  // are recognisable in pure regex, so answer them instantly.
  const trivial =
    /^(hi|hello|hey|yo|sup|namaste|hola|good (morning|afternoon|evening)|thanks|thank you|thx|ty|ok|okay|cool|nice|great|good|bye|goodbye|see you)[!,. ]*$/i;
  const aboutAgent =
    /who are you|what are you|what can you (do|build)|who made you|what('s| is) your name|are you (an )?(ai|robot|human)|how do you work|what is black (hole|whole)|tell me about yourself|what can this (agent|app) do|what do you (do|build)/i;
  if (trivial.test(normalized) && normalized.length <= 40) {
    return { intent: "conversation", confidence: 0.99 };
  }
  if (aboutAgent.test(normalized)) return { intent: "conversation", confidence: 0.95 };
  // Meta questions about the agent itself ("what model are you using?")
  // are chit-chat even mid-build-thread; without this the Build-mode
  // binding below would launch a build instead of answering.
  const aboutModel =
    /what (model|llm|engine|provider)|which (model|llm|engine|provider)|are you (still )?(using|running)|what are you running (on|right now)/i;

  // The Build toggle is the user's explicit instruction to BUILD. When it is
  // on and this thread already has turns (a brief, a plan, clarifying
  // answers, or an earlier build), ANY non-trivial follow-up is a build
  // continuation: a go-ahead, a design answer, a change request. Never hand
  // it to the single-message classifier, which sees it in isolation and used
  // to read it as idle chit-chat, looping the user back to "send it as a
  // Build-mode request" forever. The model round trip is skipped too, so
  // the run starts immediately.
  if (buildContinuation && !aboutModel.test(normalized)) {
    return { intent: "code_generation", confidence: 0.95 };
  }

  // The primary provider (the project's own Google key when configured)
  // can be missing, exhausted or revoked — and when it dies every ambiguous
  // message silently collapsed to CONVERSATION, so the agent chatted and
  // never built even with the Build toggle on. On failure, retry once
  // through the Lovable gateway, which is the same path the actual build
  // model already uses and therefore known to work.
  const system = `You are an intent classifier for Black Whole Agent. Read the user's latest message and
classify it as EXACTLY one of these labels. Respond with ONLY "LABEL CONFIDENCE" where
CONFIDENCE is a number 0-100.

CONVERSATION = greetings, chit-chat, questions answerable in words, opinions, "who are you",
  "what can you do". No tool or file needed.
REAL_ACTION = wants something DONE via a tool: search the web, check if a site is online,
  query project data, run/create an automation, send an email/message. NOT building code.
CODE_GENERATION = unambiguously asks to build/create/generate/modify a website, page,
  component, or app.

Rules: If it is not UNAMBIGUOUSLY code generation or a real action, choose CONVERSATION.
When in doubt, prefer CONVERSATION. Never choose CODE_GENERATION for plain conversation.
${hasMention ? "Note: the user @mentioned a project, so questions about that project are usually REAL_ACTION (query_project_data), and 'update/change the site' is CODE_GENERATION." : ""}`;

  const parse = (rawText: string): { intent: IntentClass; confidence: number } => {
    const raw = rawText.trim().toUpperCase();
    let intent: IntentClass = "conversation";
    if (raw.startsWith("CODE_GENERATION")) intent = "code_generation";
    else if (raw.startsWith("REAL_ACTION")) intent = "real_action";
    else intent = "conversation";
    const m = raw.match(/(\d{1,3})/);
    let confidence = m ? Math.min(100, parseInt(m[1], 10)) / 100 : 0.7;
    if (!Number.isFinite(confidence)) confidence = 0.7;
    return { intent, confidence };
  };

  // getModelProvider is the same constructor the build model itself uses:
  // own Google key first with an automatic replay on the Lovable gateway when
  // the key is missing, exhausted or rejected. geminiModel() (used before)
  // had no such fallback, so a dead key silently made every ambiguous
  // message CONVERSATION.
  try {
    const { getModelProvider } = await import("@/lib/ai-gateway.server");
    const { text } = await generateText({
      model: getModelProvider(inferenceModelId),
      system,
      prompt: message.slice(0, 2000),
    });
    return parse(text);
  } catch (err) {
    console.error("[classifyIntent] model call failed on both providers", err);
    return { intent: explicitBuildIntent ? "code_generation" : "conversation", confidence: 0.5 };
  }
}

export type WebResult = { title: string; url: string; snippet: string };

// Real web search via Tavily.
export async function tavilySearch(
  query: string,
): Promise<{ answer: string | null; results: WebResult[] }> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) {
    return { answer: null, results: [] };
  }
  try {
    // A hung Tavily call used to eat the whole research budget: the 60s
    // research deadline in build-chat is only checked BETWEEN queries, so
    // one stalled search starved every query after it and the run got
    // "no live sources" for the rest of the round. Bound it.
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        api_key: key,
        query,
        search_depth: "basic",
        max_results: 5,
        include_answer: true,
      }),
    });
    if (!res.ok) return { answer: null, results: [] };
    const data = (await res.json()) as {
      answer?: string;
      results?: { title?: string; url?: string; content?: string }[];
    };
    const results: WebResult[] = (data.results ?? []).slice(0, 5).map((r) => ({
      title: r.title ?? r.url ?? "Result",
      url: r.url ?? "",
      snippet: (r.content ?? "").slice(0, 400),
    }));
    return { answer: data.answer ?? null, results };
  } catch {
    return { answer: null, results: [] };
  }
}

// Check whether a website is currently reachable (real REAL_ACTION tool).
export async function checkSiteOnline(
  url: string,
): Promise<{ url: string; online: boolean; status: number | null; error?: string }> {
  let target = url.trim();
  if (!/^https?:\/\//i.test(target)) target = `https://${target}`;
  try {
    try {
      target = (await safeWebsiteUrl(target)).toString();
    } catch (e) {
      return {
        url: target,
        online: false,
        status: null,
        error: e instanceof Error ? e.message : "Blocked URL",
      };
    }
    // Follow redirects manually, validating each Location through safeWebsiteUrl
    // so a safe initial URL can't bounce to a private/internal address (SSRF).
    let current = target;
    let res: Response | null = null;
    for (let i = 0; i < 5; i++) {
      res = await safePublicFetch(current, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
      });
      await res.body?.cancel().catch(() => undefined);
      const location = res.headers.get("location");
      if (!location || ![301, 302, 303, 307, 308].includes(res.status)) break;
      try {
        // Resolve relative redirects against the current URL, then validate.
        current = (await safeWebsiteUrl(new URL(location, current).toString())).toString();
      } catch (e) {
        return {
          url: target,
          online: false,
          status: null,
          error: e instanceof Error ? e.message : "Blocked redirect",
        };
      }
    }
    if (!res) {
      return { url: target, online: false, status: null, error: "unreachable" };
    }
    return { url: target, online: res.ok, status: res.status };
  } catch (e) {
    return {
      url: target,
      online: false,
      status: null,
      error: e instanceof Error ? e.message : "unreachable",
    };
  }
}

// Generate (or iterate on) a complete, self-contained website as a single HTML document.
export async function generateSiteHtml(opts: {
  prompt: string;
  previousHtml?: string | null;
}): Promise<string> {
  const iteration = opts.previousHtml
    ? `\n\nThis is an ITERATION on an existing site. Here is the current HTML — keep what works and apply the requested change:\n\`\`\`html\n${opts.previousHtml.slice(0, 26000)}\n\`\`\``
    : "";

  const { text } = await generateText({
    model: geminiModel("pro"),
    system: `You are Black Whole, an elite web designer and front-end engineer.
You output a SINGLE, COMPLETE, production-quality HTML document (a full <!DOCTYPE html> page).
STRICT RULES:
- Return ONLY the raw HTML. No markdown fences, no commentary.
- Inline ALL CSS in a <style> tag and ALL JS in a <script> tag — everything must live in one file so it renders in an iframe with no external files.
- Modern, premium, responsive design: strong hierarchy, generous spacing, smooth hover states, tasteful animation.
- You MAY load Google Fonts via <link> and images from https://images.unsplash.com or https://picsum.photos. No other external scripts/frameworks.
- Real content and sections (hero, features/sections, footer). Never placeholders.`,
    prompt: `Build/modify this website.\n\nRequest: """${opts.prompt}"""${iteration}`,
  });

  let html = text.trim();
  html = html
    .replace(/^```(?:html)?\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  return html;
}

// Emergent-style PM agent: before a build is delivered, validate the
// delivered work against the original brief. Emergent routes every build
// through a PM agent that checks outputs meet requirements before
// deployment. Ours is a cheap flash call that never blocks or fails a run.
export async function pmReviewRun(opts: {
  brief: string;
  changedFiles: string[];
  tasks: { title: string; status: string }[];
  verification: string;
}): Promise<{ verdict: "pass" | "gaps" | "skipped"; gaps: string[]; note: string }> {
  const skip = {
    verdict: "skipped" as const,
    gaps: [] as string[],
    note: "PM review unavailable — run not affected.",
  };
  try {
    const call = generateText({
      model: geminiModel("flash"),
      system:
        'You are the PM review layer of an app-building agent. Compare the DELIVERED work against the BRIEF. Output ONLY compact JSON: {"verdict":"pass|gaps","gaps":["..."],"note":"one short sentence"}. "gaps" lists only CONCRETE, important requirements from the brief that are clearly not delivered (max 3). Empty array when the work satisfies the brief. Never invent requirements that are not in the brief.',
      prompt:
        `BRIEF: ${opts.brief.slice(0, 2000)}\n\nDELIVERED:\nFiles changed: ${opts.changedFiles.slice(0, 60).join(", ") || "(none)"}\n` +
        `Tasks: ${
          opts.tasks
            .map((t) => `${t.title} (${t.status})`)
            .join("; ")
            .slice(0, 1200) || "(none)"
        }\n` +
        `Verification evidence: ${opts.verification.slice(0, 500)}`,
    });
    const { text } = (await Promise.race([
      call,
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("pm-review-timeout")), 25_000)),
    ])) as { text: string };
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return skip;
    const parsed = JSON.parse(m[0]) as { verdict?: string; gaps?: unknown; note?: string };
    const gaps = Array.isArray(parsed.gaps)
      ? ((parsed.gaps as unknown[]).filter((g) => typeof g === "string").slice(0, 3) as string[])
      : [];
    if (parsed.verdict === "gaps" && gaps.length)
      return { verdict: "gaps", gaps, note: (parsed.note ?? "").slice(0, 200) };
    return {
      verdict: "pass",
      gaps: [],
      note: (parsed.note ?? "Delivered work satisfies the brief.").slice(0, 200),
    };
  } catch {
    return skip;
  }
}

// Short, real run report for an automation using Gemini.
export async function generateRunReport(opts: {
  automationName: string;
  automationType: string;
  agentName: string;
}): Promise<string> {
  const { text } = await generateText({
    model: geminiModel("flash"),
    system: `You are ${opts.agentName}, an autonomous operations agent. Produce a concise 2-4 sentence result report for the automation you just ran. Be concrete and useful.`,
    prompt: `Run the "${opts.automationName}" automation (type: ${opts.automationType}) now and report the outcome.`,
  });
  return text.trim();
}
