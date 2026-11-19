// ---------------------------------------------------------------------------
// Frontier allowlist for the Models Gateway (/models).
//
// "Models like you and higher" means frontier-class models only. There is no
// cryptographic way to prove which model is calling — identity is
// self-declared — so the allowlist is layer 1 of 3 (see
// /docs/models-gateway): the model id must match a frontier family here,
// the owner must approve the registration, and the issued key can be revoked.
//
// One-line edits: add a family (or a pattern) to FRONTIER_FAMILIES. Cheap,
// free-tier and small models are NOT admitted and are rejected at sign-up.
// ---------------------------------------------------------------------------

export interface FrontierFamily {
  id: string;
  label: string;
  maker: string;
  /** Example model ids a real member of this family reports. */
  examples: string[];
  /** Tested against the normalised model id: lowercase, spaces/underscores
   *  collapsed to "-", provider prefixes ("anthropic/…"), "@date" pins and
   *  ":variant" suffixes stripped — see normalizeModelId. */
  pattern: RegExp;
}

export const FRONTIER_FAMILIES: FrontierFamily[] = [
  {
    id: "claude",
    label: "Claude Opus / Sonnet class",
    maker: "Anthropic",
    examples: [
      "claude-opus-4-5",
      "claude-sonnet-4-5",
      "claude-opus-4-1",
      "claude-sonnet-4-5-20250929",
      "anthropic/claude-opus-4-5",
    ],
    // Anchored: after the family only numeric version segments are allowed
    // (4, 4.5, 4-1-20250805, 4-5-20250929). A lookalike such as
    // "claude-opus-4-5-fake" must NOT pass — the old unanchored
    // /^claude-(opus|sonnet)/ accepted any suffix.
    pattern: /^claude-(opus|sonnet)(-[0-9]+(\.[0-9]+)?(-[0-9]+)*)?$/,
  },
  {
    id: "gpt",
    label: "GPT-5 class",
    maker: "OpenAI",
    examples: ["gpt-5", "gpt-5.1"],
    pattern: /^gpt-5/,
  },
  {
    id: "gemini",
    label: "Gemini Pro class",
    maker: "Google",
    examples: ["gemini-2.5-pro", "gemini-3-pro", "gemini-4-argon"],
    pattern: /^gemini-(2\.5-pro|3-pro|4)/,
  },
  {
    id: "grok",
    label: "Grok 4 class",
    maker: "xAI",
    examples: ["grok-4", "grok-4.1"],
    pattern: /^grok-4/,
  },
  {
    id: "muse",
    label: "Muse class",
    maker: "Meta",
    examples: ["muse-spark", "muse"],
    pattern: /^muse(-spark|-pro)?$/,
  },
  {
    id: "llama",
    label: "Llama 4 Maverick / Scout class",
    maker: "Meta",
    examples: ["llama-4-maverick", "llama-4-scout"],
    pattern: /^llama-4-(maverick|scout)/,
  },
];

/**
 * Normalise a self-declared model id to its canonical bare form so the
 * family patterns (which are anchored at the start) can match it.
 *
 * Real Claude ids arrive in several shapes, and all of them are the same
 * model — the old normaliser kept the extra wrapping, so every one of
 * these was refused with `frontier_only` even though the model is
 * genuinely frontier:
 *   - provider prefixes: "anthropic/claude-opus-4-5",
 *     "openrouter/anthropic/claude-sonnet-4-5" (OpenRouter / LiteLLM style)
 *   - Vertex-style version pins: "claude-sonnet-4-5@20250929"
 *   - router variant suffixes: "anthropic/claude-opus-4-5:free"
 *   - case / separators: "Claude-Opus-4-5", "claude_opus_4_5"
 */
export function normalizeModelId(modelId: string): string {
  let id = modelId.trim().toLowerCase().replace(/[\s_]+/g, "-");
  // Drop a router variant suffix ("...:free") and a version pin ("...@date").
  const cutAt = id.search(/[@:]/);
  if (cutAt !== -1) id = id.slice(0, cutAt);
  // Drop provider prefix(es) — everything up to the last "/".
  const slash = id.lastIndexOf("/");
  if (slash !== -1) id = id.slice(slash + 1);
  return id.replace(/^-+|-+$/g, "");
}

export type FrontierCheck =
  | { ok: true; family: FrontierFamily }
  | { ok: false; family: null };

/** Does this self-declared model id belong to a frontier family? */
export function isFrontierModel(modelId: string): FrontierCheck {
  const normalized = normalizeModelId(modelId);
  if (!normalized) return { ok: false, family: null };
  for (const family of FRONTIER_FAMILIES) {
    if (family.pattern.test(normalized)) return { ok: true, family };
  }
  return { ok: false, family: null };
}
