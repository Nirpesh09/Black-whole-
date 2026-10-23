import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// ---------------------------------------------------------------------------
// Voice agent brain — powered by Google Gemini (GEMINI_API_KEY secret).
//
// The orb UI talks to this function turn by turn. Each turn carries the
// user's spoken transcript plus the recent conversation; the function loads
// the user's REAL project context from the database (their projects, and
// when a project is open, its latest run state and files) and asks Gemini
// to answer as Black Whole's voice agent. Gemini replies with strict JSON:
//   { "say": "<what to speak aloud>",
//     "action": null | { "type": "build", "prompt": "<build instruction>" } }
// A "build" action is dispatched by the client into the normal build agent
// (same pipeline as typing the prompt), so voice-created projects are real.
// ---------------------------------------------------------------------------

const GEMINI_MODEL = "gemini-2.5-flash";

type VoiceAction = { type: "build"; prompt: string } | null;
type VoiceReply = { say: string; action: VoiceAction; configured: boolean };

const TurnInput = z.object({
  transcript: z.string().min(1).max(2000),
  history: z
    .array(z.object({ role: z.enum(["user", "agent"]), text: z.string().max(2000) }))
    .max(10)
    .default([]),
  projectId: z.string().uuid().nullish(),
});

async function loadContext(
  supabase: SupabaseClient<Database>,
  projectId: string | null,
): Promise<string> {
  const lines: string[] = [];
  try {
    const { data: projects } = await supabase
      .from("projects")
      .select("id, name, status, updated_at")
      .order("updated_at", { ascending: false })
      .limit(12);
    const list = projects ?? [];
    lines.push(
      `The user has ${list.length} recent project(s): ` +
        (list.length
          ? list
              .map((p) => `"${p.name ?? "Untitled"}" (status: ${p.status ?? "draft"})`)
              .join("; ")
          : "none yet"),
    );
  } catch {
    lines.push("Project list unavailable.");
  }

  if (projectId) {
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

  return lines.join("\n");
}

const SYSTEM = `You are the voice agent of Black Whole, an AI website builder. You speak with the user out loud, so keep every reply short, warm and natural — at most 60 words, plain sentences, no markdown, no lists, no code.

You know the user's real account context (provided below). When they ask about their projects, their account, or how a build is going, answer from that context and teach them what is there. Never invent projects, files or run states that are not in the context.

When the user asks you to CREATE a new website/project, or to CHANGE / ADD TO the currently open project, set "action" to {"type":"build","prompt":"..."} where prompt is a complete, self-contained instruction for the website builder agent, distilled from everything the user said (include the site type, sections, style and any details they mentioned). In "say", briefly confirm what you are starting.

If the transcript is "(session started)", greet the user in one sentence and give a one-sentence summary of their projects from the context.

Reply with ONLY a JSON object: {"say": "...", "action": null} or {"say": "...", "action": {"type": "build", "prompt": "..."}}.`;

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

    const contextText = await loadContext(
      context.supabase as SupabaseClient<Database>,
      data.projectId ?? null,
    );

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
      const raw = parsed.action as { type?: unknown; prompt?: unknown } | null;
      if (raw && raw.type === "build" && typeof raw.prompt === "string" && raw.prompt.trim()) {
        action = { type: "build", prompt: raw.prompt.trim().slice(0, 4000) };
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
