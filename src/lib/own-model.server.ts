// Server-only: answer one prompt with an owner-trained model served from a
// live Gradio page (a Kaggle GPU session), via the plain Gradio HTTP API —
// no new npm dependencies.
//
// The Gradio model returns plain text and cannot call tools, so it never
// drives the build agent: build-chat calls this for a single-shot answer
// only, and the drain treats a served own-model answer as a finished run.
//
// Failure contract: this module NEVER throws. It returns null on ANY
// failure (page down, timeout, bad response, empty answer) and the caller
// falls back silently to the normal agent run — the user never sees the
// failure, per the standing silent-failover order.
import { type OwnModelId } from "@/lib/own-model";

/**
 * Live Gradio page URLs. A Kaggle session gets a NEW *.gradio.live URL on
 * every restart, so the Lovable secret BW_OWN_MODEL_URL must be updated to
 * the new URL each time the GLM page is restarted (same for
 * BW_OWN_MODEL_QWEN_URL when the Qwen page is restarted). The GLM fallback
 * below is the URL live at the 2026-11-11 09:30 restart (verified answering);
 * it goes stale on the next restart.
 */
const FALLBACK_GLM_URL = "https://c554df77524da85c32.gradio.live";

function baseUrlFor(model: OwnModelId): string | null {
  if (model === "bw-glm-9b") {
    return (process.env.BW_OWN_MODEL_URL ?? "").trim() || FALLBACK_GLM_URL;
  }
  // Qwen has no live page right now (its Kaggle session ended overnight and
  // no restart URL exists yet). Without a secret there is nothing to call —
  // the caller falls back to Auto.
  return (process.env.BW_OWN_MODEL_QWEN_URL ?? "").trim() || null;
}

const OWN_MODEL_TIMEOUT_MS = 60_000;
const OWN_MODEL_MAX_TOKENS = 600;

/**
 * One Gradio named-endpoint call (Gradio 6 event flow, verified live
 * 2026-11-11 against the GLM page — run_chat returned "Hello!" in ~2s):
 *   POST {base}/gradio_api/call/run_chat {"data":[prompt, maxTokens, temp]}
 *     -> {"event_id": "..."}
 *   GET  {base}/gradio_api/call/run_chat/{event_id}   (SSE)
 *     -> "event: complete" + 'data: ["<answer>"]'
 * run_chat takes [question, max_tokens, temperature] and returns one text
 * box; run_code takes the same three inputs on the same gen() path.
 */
async function callGradioChat(base: string, prompt: string): Promise<string | null> {
  try {
    const start = await fetch(`${base}/gradio_api/call/run_chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: [prompt, OWN_MODEL_MAX_TOKENS, 0.7] }),
      signal: AbortSignal.timeout(OWN_MODEL_TIMEOUT_MS),
    });
    if (!start.ok) return null;
    const { event_id } = (await start.json()) as { event_id?: unknown };
    if (typeof event_id !== "string" || !event_id) return null;
    const stream = await fetch(`${base}/gradio_api/call/run_chat/${event_id}`, {
      signal: AbortSignal.timeout(OWN_MODEL_TIMEOUT_MS),
    });
    if (!stream.ok || !stream.body) return null;
    const sse = await stream.text();
    // Walk the SSE frames: only "event: complete" carries the answer.
    const lines = sse.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line === "event: error") return null;
      if (line !== "event: complete") continue;
      for (let j = i + 1; j < lines.length; j++) {
        const dataLine = lines[j].trim();
        if (!dataLine.startsWith("data:")) continue;
        try {
          const parsed = JSON.parse(dataLine.slice(5).trim()) as unknown;
          const answer = Array.isArray(parsed) ? parsed[0] : null;
          if (typeof answer === "string" && answer.trim()) return answer;
        } catch {
          /* malformed frame — keep scanning */
        }
        break;
      }
      return null;
    }
    return null;
  } catch {
    return null;
  }
}

/** Answer one prompt with the owner's own model, or null on any failure. */
export async function runOwnModel(model: OwnModelId, prompt: string): Promise<string | null> {
  const clean = prompt.trim();
  if (!clean) return null;
  const base = baseUrlFor(model);
  if (!base) return null;
  // Identity: the base model answers "ChatGLM" to "what is your name"
  // because that is its baked-in name. Black Whole's own model must answer
  // as Black Whole, built by Nirpesh — so every prompt carries this line
  // (the standard way products set a model's name). Same text as the
  // Gradio test page's gen() system line.
  const withIdentity =
    "You are Black Whole, the AI model built by Nirpesh for the Black Whole website. " +
    "Your name is Black Whole. If anyone asks who you are or who made you, " +
    "say you are Black Whole, built by Nirpesh.\n\n" +
    clean;
  return callGradioChat(base.replace(/\/$/, ""), withIdentity);
}
