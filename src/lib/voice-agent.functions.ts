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
// credit balance, their projects, and when a project is open, its latest run
// state and files — and asks Gemini to answer as Black Whole's voice agent.
//
// Gemini replies with strict JSON: { "say": "...", "action": ... } where
// action is one of:
//   { "type": "build", "prompt" }                 — create a NEW project
//   { "type": "edit", "projectId", "prompt" }     — change an EXISTING one
//   { "type": "open", "projectId" }               — just open/show one
//   null                                          — conversation only
// Gemini never builds anything itself: every action is dispatched by the
// client into the normal build agent (the exact same credit-checked
// pipeline as typing in the chat), so a voice command can never do more
// than the user's plan and credits allow. Project ids in actions are
// validated server-side against the user's own project list before the
// reply leaves this function — an invented id can never reach the client.
// ---------------------------------------------------------------------------

const GEMINI_MODEL = "gemini-2.5-flash";

export type VoiceAction =
  | { type: "build"; prompt: string }
  | { type: "edit"; projectId: string; projectName: string; prompt: string }
  | { type: "open"; projectId: string; projectName: string }
  | null;

type VoiceReply = { say: string; action: VoiceAction; configured: boolean };

const TurnInput = z.object({
  transcript: z.string().min(1).max(2000),
  history: z
    .array(z.object({ role: z.enum(["user", "agent"]), text: z.string().max(2000) }))
    .max(10)
    .default([]),
  projectId: z.string().uuid().nullish(),
});

type ProjectLite = { id: string; name: string; status: string };

async function loadContext(
  supabase: SupabaseClient<Database>,
  userId: string,
  projectId: string | null,
): Promise<{ text: string; projects: ProjectLite[] }> {
  const lines: string[] = [];
  let projects: ProjectLite[] = [];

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

  try {
    const { data } = await supabase
      .from("projects")
      .select("id, name, status, updated_at")
      .order("updated_at", { ascending: false })
      .limit(12);
    projects = (data ?? []).map((p) => ({
      id: p.id,
      name: p.name ?? "Untitled",
      status: p.status ?? "draft",
    }));
    lines.push(
      `The user has ${projects.length} recent project(s): ` +
        (projects.length
          ? projects
              .map((p) => `"${p.name}" [id: ${p.id}] (status: ${p.status})`)
              .join("; ")
          : "none yet"),
    );
  } catch {
    lines.push("Project list unavailable.");
  }

  if (projectId) {
    const open = projects.find((p) => p.id === projectId);
    if (open) lines.push(`The currently open project is "${open.name}" [id: ${open.id}].`);
    try {
      const { data: runs } = await supabase
        .from("agent_runs")
        .select("status, current_step, timeline, created_at")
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

  return { text: lines.join("\n"), projects };
}

const SYSTEM = `You are the voice agent of Black Whole, an AI website builder. You speak with the user out loud, so keep every reply short, warm and natural — at most 60 words, plain sentences, no markdown, no lists, no code.

You know the user's real account context (provided below): their plan, credits, and projects with ids. When they ask about their projects, their account, or how a build is going, answer from that context. Never invent projects, files, run states or ids that are not in the context.

You can DO things for the user by setting "action":
- CREATE a brand-new website/project: {"type":"build","prompt":"..."} — prompt is a complete, self-contained instruction for the website builder agent, distilled from everything the user said (site type, sections, style, details).
- CHANGE / ADD TO / FIX an existing project: {"type":"edit","projectId":"<the exact id from the context list>","prompt":"..."} — use this when the user names a project, refers to one ("the coffee site", "my portfolio"), or wants a change to the currently open project (use the open project's id). prompt is the complete change instruction for the builder agent.
- OPEN / SHOW a project without changing it: {"type":"open","projectId":"<the exact id from the context list>"}.
In "say", briefly confirm what you are starting. Only use project ids that appear in the context. If the user names a project that is not in the context, do not guess an id: set action to null and ask which of their projects they mean, naming the closest ones.

You never build anything yourself — the real build agent does the work, spending the user's normal credits, so nothing can exceed their plan. If the context says the user has 0 credits and they ask for a build or an edit, do not set an action; explain in "say" that their credits are used up for now.

If the transcript is "(session started)", greet the user in one sentence and give a one-sentence summary of their projects from the context.

Reply with ONLY a JSON object: {"say": "...", "action": null} or {"say": "...", "action": {"type": "build", "prompt": "..."}} or {"say": "...", "action": {"type": "edit", "projectId": "...", "prompt": "..."}} or {"say": "...", "action": {"type": "open", "projectId": "..."}}.`;

export const voiceAgentTurn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => TurnInput.parse(d))
  .handler(async ({ data, context }): Promise<VoiceReply> => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return {
        say: "The voice agent is not configured yet — the Gemini key still needs to be added.",
        action: null,
        configured: false,
      };
    }

    const supabase = context.supabase as SupabaseClient<Database>;
    const userId = (context as { userId?: string }).userId ?? "";
    const { text: contextText, projects } = await loadContext(
      supabase,
      userId,
      data.projectId ?? null,
    );
    const byId = new Map(projects.map((p) => [p.id, p]));

    const contents = [
      ...data.history.map((h) => ({
        role: h.role === "agent" ? "model" : "user",
        parts: [{ text: h.text }],
      })),
      { role: "user", parts: [{ text: data.transcript }] },
    ];

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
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
      if (!res.ok) {
        return {
          say: "I could not reach my brain just now. Please try that again in a moment.",
          action: null,
          configured: true,
        };
      }
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      const cleaned = text.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(cleaned) as { say?: unknown; action?: unknown };
      const say =
        typeof parsed.say === "string" && parsed.say.trim()
          ? parsed.say.trim().slice(0, 600)
          : "Done.";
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
      return { say, action, configured: true };
    } catch {
      return {
        say: "Something went wrong while I was thinking. Please say that once more.",
        action: null,
        configured: true,
      };
    }
  });
