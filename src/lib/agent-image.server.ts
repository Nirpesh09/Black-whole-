// ---------------------------------------------------------------------------
// Agent image generation.
//
// The agent can art-direct and produce a real image for the user's app (hero
// art, illustration, icon set, social card). This module owns the provider
// call and the storage upload, so the tool in build-chat only has to say what
// it wants and stream the result.
//
// Primary provider: Google Gemini image models on the platform GEMINI_API_KEY
// (the key the app already holds). Gemini has shipped several image model ids
// and retired others, so we try a short, ordered list of known-good ids and
// two request shapes (generateContent with IMAGE modality, then Imagen
// predict) before giving up. Secondary provider: the NVIDIA NIM image key
// already used by the Game Builder, as a last-resort fallback.
//
// The returned URL is a real public URL in the app's storage bucket, so the
// image renders in chat and can be placed on the page like any other asset.
// ---------------------------------------------------------------------------

import { sanitizeStorageSegment, validateImageBytes } from "@/lib/upload-validation.server";

export type GeneratedImage = {
  ok: boolean;
  /** Public URL of the generated image (present when ok). */
  url?: string;
  /** The exact prompt that produced it. */
  prompt: string;
  /** The model that produced it. */
  model?: string;
  /** Provider family, for honest reporting. */
  provider?: "gemini" | "imagen" | "nvidia";
  /** Real error text when ok is false. */
  error?: string;
};

/** Gemini image-capable model ids, best first. */
const GEMINI_IMAGE_MODELS = [
  "gemini-3-pro-image-preview",
  "gemini-2.5-flash-image",
  "gemini-2.5-flash-image-preview",
  "gemini-flash-image",
];

/** Imagen predict models, best first. */
const IMAGEN_MODELS = ["imagen-4.0-generate-001", "imagen-3.0-generate-002", "imagen-4.0-fast-generate-001"];

const ASPECTS: Record<string, string> = {
  "1:1": "1:1",
  square: "1:1",
  "16:9": "16:9",
  wide: "16:9",
  "9:16": "9:16",
  tall: "9:16",
  "4:3": "4:3",
  "3:4": "3:4",
};

function geminiKey(): string | null {
  return (
    process.env.GEMINI_API_KEY ??
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ??
    process.env.GOOGLE_API_KEY ??
    null
  );
}

function normaliseAspect(a?: string): string {
  if (!a) return "16:9";
  return ASPECTS[a.trim().toLowerCase()] ?? "16:9";
}

/** Pull the first inline image out of any Gemini/Imagen response shape. */
function extractBase64(json: unknown): string | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const j = json as any;
  const parts = j?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    for (const p of parts) {
      const b64 = p?.inlineData?.data ?? p?.inline_data?.data;
      if (typeof b64 === "string" && b64.length > 100) return b64;
    }
  }
  // Imagen predict shape
  const preds = j?.predictions;
  if (Array.isArray(preds)) {
    for (const p of preds) {
      const b64 = p?.bytesBase64Encoded ?? p?.image?.imageBytes ?? p?.bytesBase64Encoded;
      if (typeof b64 === "string" && b64.length > 100) return b64;
    }
  }
  return null;
}

async function geminiGenerateContent(
  key: string,
  model: string,
  prompt: string,
  aspect: string,
): Promise<{ b64: string } | { error: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
  const body = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      responseModalities: ["IMAGE"],
      imageConfig: { aspectRatio: aspect },
    },
  };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) {
      const text = (await res.text().catch(() => "")).slice(0, 200);
      return { error: `${model} HTTP ${res.status}: ${text}` };
    }
    const json = await res.json();
    const b64 = extractBase64(json);
    if (!b64) return { error: `${model}: no image in response` };
    return { b64 };
  } catch (e) {
    return { error: `${model}: ${e instanceof Error ? e.message : String(e)}` };
  }
}

async function imagenPredict(
  key: string,
  model: string,
  prompt: string,
  aspect: string,
): Promise<{ b64: string } | { error: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict?key=${encodeURIComponent(key)}`;
  const body = {
    instances: [{ prompt }],
    parameters: { sampleCount: 1, aspectRatio: aspect },
  };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) {
      const text = (await res.text().catch(() => "")).slice(0, 200);
      return { error: `${model} HTTP ${res.status}: ${text}` };
    }
    const json = await res.json();
    const b64 = extractBase64(json);
    if (!b64) return { error: `${model}: no image in response` };
    return { b64 };
  } catch (e) {
    return { error: `${model}: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/**
 * Generate one image and store it. Never throws: a provider failure comes back
 * as `{ ok: false, error }` so the agent can report the real reason honestly.
 */
export async function generateAgentImage(opts: {
  prompt: string;
  aspect?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabaseAdmin?: any;
  ownerId?: string;
}): Promise<GeneratedImage> {
  const prompt = (opts.prompt ?? "").trim().slice(0, 1800);
  if (!prompt) return { ok: false, prompt, error: "A prompt is required." };
  const aspect = normaliseAspect(opts.aspect);
  const errors: string[] = [];

  let b64: string | null = null;
  let usedModel = "";
  let provider: GeneratedImage["provider"] = "gemini";

  const key = geminiKey();
  if (key) {
    for (const model of GEMINI_IMAGE_MODELS) {
      const r = await geminiGenerateContent(key, model, prompt, aspect);
      if ("b64" in r) {
        b64 = r.b64;
        usedModel = model;
        provider = "gemini";
        break;
      }
      errors.push(r.error);
    }
    if (!b64) {
      for (const model of IMAGEN_MODELS) {
        const r = await imagenPredict(key, model, prompt, aspect);
        if ("b64" in r) {
          b64 = r.b64;
          usedModel = model;
          provider = "imagen";
          break;
        }
        errors.push(r.error);
      }
    }
  } else {
    errors.push("No Gemini API key is configured on the server.");
  }

  // Last resort: the NVIDIA image key the Game Builder already uses.
  if (!b64) {
    try {
      const { callNvidiaImage } = await import("@/lib/ai-gateway.server");
      const buf = await callNvidiaImage({ prompt });
      if (buf?.length) {
        b64 = buf.toString("base64");
        usedModel = "stable-image-3-medium";
        provider = "nvidia";
      }
    } catch (e) {
      errors.push(`nvidia: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  if (!b64) {
    return { ok: false, prompt, error: errors.slice(0, 3).join(" | ") || "Image generation failed." };
  }

  // Store it so the URL is stable and public (never a giant data URL in chat).
  if (opts.supabaseAdmin) {
    try {
      // Provider bytes are untrusted input too: verify they are really a
      // raster image (and cap the size) before storing them as one, so a
      // misbehaving provider response can never land an HTML/SVG/script
      // file in the public bucket under an image/png content type. The
      // stored extension and content type come from the sniffed type.
      const bytes = Buffer.from(b64, "base64");
      const checked = validateImageBytes(new Uint8Array(bytes), {
        maxBytes: 10 * 1024 * 1024,
      });
      if (!checked.ok) {
        return { ok: false, prompt, error: `Generated image failed validation: ${checked.error}` };
      }
      const id = (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`).slice(0, 12);
      const path = `agent-images/${sanitizeStorageSegment(opts.ownerId)}/${id}.${checked.ext}`;
      const { error: upErr } = await opts.supabaseAdmin.storage
        .from("avatars")
        .upload(path, bytes, { contentType: checked.mime, upsert: true });
      if (!upErr) {
        const { data } = opts.supabaseAdmin.storage.from("avatars").getPublicUrl(path);
        if (data?.publicUrl) {
          return { ok: true, url: data.publicUrl, prompt, model: usedModel, provider };
        }
      } else {
        errors.push(`upload: ${upErr.message ?? String(upErr)}`);
      }
    } catch (e) {
      errors.push(`upload: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // Storage unavailable: hand back the bytes as a data URL so the user still
  // sees the image rather than a failure — but only after the same image
  // check, so unverified bytes are never handed out labelled as an image.
  const fallbackBytes = new Uint8Array(Buffer.from(b64, "base64"));
  const fallbackChecked = validateImageBytes(fallbackBytes, { maxBytes: 10 * 1024 * 1024 });
  if (!fallbackChecked.ok) {
    return { ok: false, prompt, error: `Generated image failed validation: ${fallbackChecked.error}` };
  }
  return { ok: true, url: `data:${fallbackChecked.mime};base64,${b64}`, prompt, model: usedModel, provider };
}
