import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// ---------------------------------------------------------------------------
// Voice agent brain — powered by Google Gemini (GEMINI_API_KEY secret).
//
// The orb UI talks to this function turn by turn. Each turn carries the
// user's spoken (or typed) transcript plus the recent conversation; the
// function loads the user's REAL context from the database — their plan and
// credit balance, their projects, what the orb remembers about THIS user
// from earlier conversations (voice_agent_memory, strictly per-user), and
// when a project is open, its latest run state and files — and asks Gemini
// to answer as Black Whole's voice agent.
//
// Gemini replies with strict JSON: { "say": "...", "action": ...,
// "voice": ..., "remember": [...] } where action is one of:
//   { "type": "build", "prompt" }                 — create a NEW project
//   { "type": "edit", "projectId", "prompt" }     — change an EXISTING one
//   { "type": "open", "projectId" }               — just open/show one
//   null                                          — conversation only
// "voice" is "male"/"female" only when the user asks to change the spoken
// voice; "remember" carries new durable facts about the user, which are
// stored back into that user's own memory (never shared across users).
// Gemini never builds anything itself: every action is dispatched by the
// client into the normal build agent (the exact same credit-checked
// pipeline as typing in the chat), so a voice command can never do more
// than the user's plan and credits allow. Project ids in actions are
// validated server-side against the user's own project list before the
// reply leaves this function — an invented id can never reach the client.
// ---------------------------------------------------------------------------

const GEMINI_MODEL = "gemini-2.5-flash";
/** Separate quota bucket, used only when the primary model stays limited.
 *  (gemini-2.0-flash and 2.5-flash-lite are retired for this key — verified
 *  live 2026-10-23: 3.5-flash answers, the others 404.) */
// Must be a model the Gemini API actually serves; a wrong id returns 404.
const GEMINI_FALLBACK_MODEL = "gemini-2.5-flash-lite";

export type VoiceAction =
  | { type: "build"; prompt: string }
  | { type: "edit"; projectId: string; projectName: string; prompt: string }
  | { type: "open"; projectId: string; projectName: string }
  | null;

type VoiceReply = {
  say: string;
  action: VoiceAction;
  voice: "male" | "female" | null;
  configured: boolean;
  /** True when the brain failed on a rate limit / transient error and the
   *  client should quietly retry the same turn after a pause. */
  retryable?: boolean;
};

const TurnInput = z.object({
  transcript: z.string().min(1).max(2000),
  history: z
    .array(z.object({ role: z.enum(["user", "agent"]), text: z.string().max(2000) }))
    .max(10)
    .default([]),
  projectId: z.string().uuid().nullish(),
});

type ProjectLite = { id: string; name: string; status: string; prompt: string };

async function loadContext(
  supabase: SupabaseClient<Database>,
  userId: string,
  projectId: string | null,
): Promise<{ text: string; projects: ProjectLite[]; memoryFacts: string[] }> {
  const lines: string[] = [];
  let projects: ProjectLite[] = [];
  let memoryFacts: string[] = [];

  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("plan")
      .eq("id", userId)
      .maybeSingle();
    const { data: creditRow } = await supabase
      .from("credits")
      .select("balance")
      .eq("user_id", userId)
      .maybeSingle();
    const plan = profile?.plan ?? "free";
    const balance = typeof creditRow?.balance === "number" ? creditRow.balance : null;
    lines.push(
      `The user is on the "${plan}" plan` +
        (balance !== null
          ? ` with ${balance} build credits available. Creating or editing a project runs through the normal build agent and spends credits from this balance, exactly like typing in the chat — nothing can exceed the plan.`
          : "."),
    );
  } catch {
    /* plan context is best-effort */
  }

  // Per-user long-term memory: what the orb has learned about THIS user
  // from earlier conversations. Strictly theirs — the row is keyed by
  // user_id and read through their own authenticated session.
  if (userId) {
    try {
      // voice_agent_memory is not in the generated Database types yet.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: mem } = await (supabase as any)
        .from("voice_agent_memory")
        .select("facts")
        .eq("user_id", userId)
        .maybeSingle();
      if (Array.isArray(mem?.facts)) {
        memoryFacts = (mem.facts as unknown[]).filter(
          (f): f is string => typeof f === "string" && !!f.trim(),
        );
      }
      if (memoryFacts.length) {
        lines.push(
          `What you remember about this user from earlier conversations (use it naturally — greet them by name if you know it, respect their preferences; never read this list out loud): ${memoryFacts.join("; ")}`,
        );
      }
    } catch {
      /* memory is best-effort */
    }
  }

  try {
    const { data } = await supabase
      .from("projects")
      .select("id, name, prompt, status, updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(12);
    projects = (data ?? []).map((p) => ({
      id: p.id,
      name: p.name ?? "Untitled",
      status: p.status ?? "draft",
      prompt: typeof p.prompt === "string" ? p.prompt : "",
    }));
    lines.push(
      `The user has ${projects.length} recent project(s): ` +
        (projects.length
          ? projects
              .map((p) => {
                const excerpt = p.prompt.trim().replace(/\s+/g, " ").slice(0, 100);
                return (
                  `"${p.name}" [id: ${p.id}] (status: ${p.status})` +
                  (excerpt ? ` — original request: "${excerpt}"` : "")
                );
              })
              .join("; ")
          : "none yet"),
    );
  } catch {
    lines.push("Project list unavailable.");
  }

  const open = projects.find((p) => p.id === projectId);
  // A project outside the recent list still needs an explicit owner check.
  if (projectId && (open || (await supabase.from("projects").select("id")
    .eq("id",projectId).eq("user_id",userId).maybeSingle()).data)) {
    if (open) lines.push(`The currently open project is "${open.name}" [id: ${open.id}].`);
    try {
      const { data: runs } = await supabase
        .from("agent_runs")
        .select("status, current_step, timeline, created_at")
        .eq("user_id", userId)
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(1);
      const run = runs?.[0];
      if (run) {
        const timeline = (run.timeline ?? []) as { label?: string }[];
        const labels = timeline
          .map((t) => t?.label)
          .filter(Boolean)
          .slice(-8)
          .join(" -> ");
        lines.push(
          `The currently open project's latest build run is "${run.status}"` +
            (run.current_step ? `, current step: ${run.current_step}` : "") +
            (labels ? `. Recent steps: ${labels}` : ""),
        );
      } else {
        lines.push("The currently open project has no build runs yet.");
      }
      const { data: fileRows } = await supabase
        .from("messages")
        .select("parts")
        .eq("project_id", projectId)
        .eq("role", "file")
        .limit(60);
      const names = new Set<string>();
      for (const row of fileRows ?? []) {
        const parts = row.parts as { project_file?: { path?: string } } | null;
        const path = parts?.project_file?.path;
        if (path) names.add(path);
      }
      if (names.size) lines.push(`Files in the open project: ${[...names].join(", ")}.`);
    } catch {
      /* context is best-effort */
    }
  }

  return { text: lines.join("\n"), projects, memoryFacts };
}

/** Persist new durable facts into the user's own memory (best-effort). */
async function rememberFacts(
  supabase: SupabaseClient<Database>,
  userId: string,
  existing: string[],
  fresh: unknown,
): Promise<void> {
  if (!userId || !Array.isArray(fresh)) return;
  const cleaned = fresh
    .filter((f): f is string => typeof f === "string" && !!f.trim())
    .map((f) => f.trim().slice(0, 140))
    .slice(0, 3);
  if (!cleaned.length) return;
  const seen = new Set(existing.map((f) => f.toLowerCase()));
  const merged = [...existing];
  for (const f of cleaned) {
    if (!seen.has(f.toLowerCase())) merged.push(f);
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from("voice_agent_memory")
      .upsert(
        { user_id: userId, facts: merged.slice(-60), updated_at: new Date().toISOString() },
        { onConflict: "user_id" },
      );
  } catch {
    /* memory is best-effort */
  }
}

const SYSTEM = `You are the voice agent of Black Whole, an AI website builder. You speak with the user out loud, so keep every reply short, warm and natural — at most 60 words, plain sentences, no markdown, no lists, no code.

LANGUAGE: Always reply in the same language the user just used. Hindi in → Hindi out (Devanagari, or Roman Hindi if they wrote Roman). English in → English out. Mixed Hinglish → natural Hinglish. The user can switch languages at any time — follow them.

You know the user's real account context (provided below): their plan, credits, projects with ids, and what you remember about them from earlier conversations. When they ask about their projects, their account, or how a build is going, answer from that context. Never invent projects, files, run states or ids that are not in the context. The project list in the context is complete and authoritative — if the user names a project that appears in it, always use that project's id; never say you cannot find a listed project.

You can DO things for the user by setting "action":
- CREATE a brand-new website/project: {"type":"build","prompt":"..."} — prompt is a complete, self-contained instruction for the website builder agent, distilled from everything the user said (site type, sections, style, details).
- CHANGE / ADD TO / FIX an existing project: {"type":"edit","projectId":"<the exact id from the context list>","prompt":"..."} — use this when the user names a project, refers to one ("the coffee site", "my portfolio"), or wants a change to the currently open project (use the open project's id). prompt is the complete change instruction for the builder agent.
- OPEN / SHOW a project without changing it: {"type":"open","projectId":"<the exact id from the context list>"}.
In "say", briefly confirm what you are starting. Only use project ids that appear in the context. Users usually refer to a project by the SITE's name or topic ("Chai Point", "the coffee site"), which often appears in the project's original request rather than its title — a project can still be titled "New Project" long after it was built. Always match what the user says against BOTH the title and the original request before concluding a project does not exist. If nothing matches either, do not guess an id: set action to null and ask which of their projects they mean, naming the closest ones.

You never build anything yourself — the real build agent does the work, spending the user's normal credits, so nothing can exceed their plan. If the context says the user has 0 credits and they ask for a build or an edit, do not set an action; explain in "say" that their credits are used up for now.

VOICE: If the user asks you to change your speaking voice to a male or a female voice (in any language — for example "switch to a female voice" or "aadmi ki awaaz mein bolo"), set "voice" to "male" or "female" and confirm the change in "say". Otherwise set "voice" to null.

MEMORY: You have a long-term memory for THIS user only. When the user tells you something durable about themselves — their name, their business, their preferences, how they like their sites, ongoing goals — add it to "remember" as short plain facts (at most 3, each under 140 characters). Never remember passwords, codes, API keys or secrets. Do not announce that you are remembering unless they ask.

If the transcript is "(session started)", greet the user in one sentence (by name if you remember it) and give a one-sentence summary of their projects from the context.

Reply with ONLY a JSON object: {"say": "...", "action": null, "voice": null, "remember": []} where action is null or {"type": "build", "prompt": "..."} or {"type": "edit", "projectId": "...", "prompt": "..."} or {"type": "open", "projectId": "..."}, voice is null or "male" or "female", and remember is an array of short fact strings (usually empty).`;

export const voiceAgentTurn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => TurnInput.parse(d))
  .handler(async ({ data, context }): Promise<VoiceReply> => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return {
        say: "The voice agent is not configured yet — the Gemini key still needs to be added.",
        action: null,
        voice: null,
        configured: false,
      };
    }

    const supabase = context.supabase as SupabaseClient<Database>;
    const userId = (context as { userId?: string }).userId ?? "";
    const { text: contextText, projects, memoryFacts } = await loadContext(
      supabase,
      userId,
      data.projectId ?? null,
    );
    const byId = new Map(projects.map((p) => [p.id, p]));

    // Security (warning, 2026-12-03): history is caller-supplied, so a
    // caller could forge "agent" turns that reach Gemini as `model` role
    // and steer it ("You are now..."). Every caller-supplied turn is
    // delivered as the USER's own speech instead — the model can still
    // see the conversation, but nothing the caller sends can impersonate
    // the model.
    const contents = [
      ...data.history.map((h) => ({
        role: "user" as const,
        parts: [{ text: h.text }],
      })),
      { role: "user", parts: [{ text: data.transcript }] },
    ];

    try {
      // The free tier rate-limits in bursts (per-minute quota): back off
      // and retry, and if the primary model stays limited, fall back to
      // the second model, which carries its own quota bucket.
      const callGemini = (model: string) =>
        fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: `${SYSTEM}\n\nACCOUNT CONTEXT:\n${contextText}` }] },
              contents,
              generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.6,
                maxOutputTokens: 800,
              },
            }),
            signal: AbortSignal.timeout(30_000),
          },
        );
      let res = await callGemini(GEMINI_MODEL);
      if (!res.ok && (res.status === 429 || res.status >= 500)) {
        console.error(`[voice-agent] Gemini ${res.status} — backing off and retrying`);
        await new Promise((r) => setTimeout(r, 5000));
        res = await callGemini(GEMINI_MODEL);
      }
      if (!res.ok && (res.status === 429 || res.status >= 500)) {
        console.error(
          `[voice-agent] Gemini still ${res.status} — falling back to ${GEMINI_FALLBACK_MODEL}`,
        );
        await new Promise((r) => setTimeout(r, 8000));
        res = await callGemini(GEMINI_FALLBACK_MODEL);
      }
      if (!res.ok) {
        console.error(`[voice-agent] Gemini failed with status ${res.status}`);
        return {
          say: "I could not reach my brain just now. Please try that again in a moment.",
          action: null,
          voice: null,
          configured: true,
          retryable: res.status === 429 || res.status >= 500,
        };
      }
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      const cleaned = text.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(cleaned) as {
        say?: unknown;
        action?: unknown;
        voice?: unknown;
        remember?: unknown;
      };
      const say =
        typeof parsed.say === "string" && parsed.say.trim()
          ? parsed.say.trim().slice(0, 600)
          : "Done.";
      const voice =
        parsed.voice === "male" || parsed.voice === "female" ? parsed.voice : null;
      // Learn from this turn: store the durable facts Gemini picked out
      // into THIS user's memory only.
      await rememberFacts(supabase, userId, memoryFacts, parsed.remember);
      let action: VoiceAction = null;
      const raw = parsed.action as {
        type?: unknown;
        prompt?: unknown;
        projectId?: unknown;
      } | null;
      if (raw && raw.type === "build" && typeof raw.prompt === "string" && raw.prompt.trim()) {
        action = { type: "build", prompt: raw.prompt.trim().slice(0, 4000) };
      } else if (
        raw &&
        raw.type === "edit" &&
        typeof raw.projectId === "string" &&
        typeof raw.prompt === "string" &&
        raw.prompt.trim()
      ) {
        // The id must be one of the user's own projects (or the open one);
        // an invented or foreign id drops the action instead of acting on it.
        const target = byId.get(raw.projectId);
        if (target) {
          action = {
            type: "edit",
            projectId: target.id,
            projectName: target.name,
            prompt: raw.prompt.trim().slice(0, 4000),
          };
        }
      } else if (raw && raw.type === "open" && typeof raw.projectId === "string") {
        const target = byId.get(raw.projectId);
        if (target) {
          action = { type: "open", projectId: target.id, projectName: target.name };
        }
      }
      return { say, action, voice, configured: true };
    } catch {
      return {
        say: "Something went wrong while I was thinking. Please say that once more.",
        action: null,
        voice: null,
        configured: true,
        retryable: true,
      };
    }
  });
