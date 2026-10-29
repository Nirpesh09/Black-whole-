// ---------------------------------------------------------------------------
// Durable-memory recall for the Normal Agent.
//
// The agent already had `remember` and `recall_memory` tools, but a memory was
// only ever seen when the model happened to ask for it — so a preference saved
// in one run could be silently ignored in the next. This module loads the
// user's real saved memories BEFORE the model is called and ranks them against
// the request, so every run starts already knowing the user.
//
// Rows come from public.agent_memory — the same table the Memory page
// (listSavedFacts) and the `remember` tool write — so there is exactly one
// memory, one source of truth, and nothing is fabricated for the UI.
// ---------------------------------------------------------------------------

export type RunMemory = { id: string; kind: string; content: string };

type MemoryRow = {
  id: string;
  kind: string | null;
  content: string;
  memory_type?: string | null;
  created_at?: string | null;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MemoryClient = any;

/** Words that carry no signal when matching a request against a memory. */
const STOP = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "have",
  "your",
  "you",
  "are",
  "was",
  "were",
  "will",
  "can",
  "not",
  "but",
  "all",
  "any",
  "our",
  "their",
  "they",
  "them",
  "then",
  "than",
  "into",
  "when",
  "what",
  "how",
  "why",
  "who",
  "use",
  "using",
  "make",
  "add",
  "want",
  "need",
  "like",
  "just",
  "also",
  "about",
  "more",
  "most",
  "some",
  "such",
  "very",
  "page",
  "pages",
  "site",
  "website",
  "please",
  "should",
  "would",
  "could",
  "does",
  "did",
  "its",
]);

/** A standing preference outranks a passing note when nothing else matches. */
const KIND_WEIGHT: Record<string, number> = {
  instruction: 1.6,
  preference: 1.4,
  decision: 1.25,
  fact: 1,
  note: 0.8,
};

function tokens(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (raw.length < 3 || STOP.has(raw)) continue;
    out.add(raw);
  }
  return out;
}

/** Fresh memories matter more; the curve flattens after a month. */
function recencyBoost(createdAt?: string | null): number {
  if (!createdAt) return 0;
  const ageDays = (Date.now() - new Date(createdAt).getTime()) / 86_400_000;
  if (!Number.isFinite(ageDays) || ageDays < 0) return 0;
  return Math.max(0, 1 - ageDays / 30) * 0.6;
}

/**
 * Rank real saved memories against this request.
 *
 * Matching is keyword overlap on real content, normalised so a long memory
 * never wins just by being long. With no overlap the standing kinds and
 * recency still order the list, so the user's saved preferences keep applying
 * even on a request that shares no words with them.
 */
export function rankMemories(rows: MemoryRow[], query: string, limit = 6): RunMemory[] {
  const wanted = tokens(query);
  const scored = rows.map((row) => {
    const kind = (row.kind ?? row.memory_type ?? "note").toLowerCase();
    const words = tokens(row.content);
    let overlap = 0;
    for (const word of wanted) if (words.has(word)) overlap += 1;
    const relevance = wanted.size ? overlap / Math.sqrt(wanted.size * Math.max(words.size, 1)) : 0;
    return {
      row,
      kind,
      score: relevance * 6 + (KIND_WEIGHT[kind] ?? 0.8) + recencyBoost(row.created_at),
    };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ row, kind }) => ({ id: row.id, kind, content: row.content }));
}

/** The user's own memories, newest first, narrowed to the ones this request needs. */
export async function recallRunMemories(
  client: MemoryClient,
  query: string,
  limit = 6,
): Promise<RunMemory[]> {
  try {
    const { data, error } = await client
      .from("agent_memory")
      .select("id, kind, content, memory_type, created_at")
      .order("created_at", { ascending: false })
      .limit(120);
    if (error || !Array.isArray(data)) return [];
    return rankMemories(data as MemoryRow[], query, limit);
  } catch {
    // Memory is an enhancement, never a reason a real build fails.
    return [];
  }
}

/**
 * Mark the memories this run actually used. Bookkeeping only — the Memory page
 * reads `last_used_at`, and a failure here must never affect the run.
 */
export async function touchRunMemories(client: MemoryClient, ids: string[]): Promise<void> {
  if (!ids.length) return;
  try {
    await client
      .from("agent_memory")
      .update({ last_used_at: new Date().toISOString() })
      .in("id", ids);
  } catch {
    /* bookkeeping only */
  }
}

/** The prompt block that puts those memories in front of the model. */
export function memoryPromptBlock(items: RunMemory[]): string {
  if (!items.length) return "";
  return [
    ``,
    `WHAT YOU ALREADY KNOW ABOUT THIS USER (durable memory saved in earlier conversations — real saved facts, not guesses):`,
    ...items.map((m) => `- [${m.kind}] ${m.content}`),
    `Use these to personalise the work. Never invent a memory that is not listed above. If one is clearly out of date, or the user corrects it, save the correction with remember.`,
  ].join("\n");
}
