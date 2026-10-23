import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Checkpoints v2 — conversation + agent-memory snapshots.
 *
 * A checkpoint's `context_snapshot` (jsonb on project_checkpoints) stores, next
 * to the existing file/HTML snapshot:
 *   - the project's conversation at that moment (user/assistant rows of the
 *     `messages` table — the same table the workspace chat history reads), and
 *   - the user's `agent_memory` rows at that moment (memory is user/agent
 *     scoped in this product, not project scoped).
 *
 * Old checkpoints have no snapshot: they restore files/preview only, exactly
 * as before. Every read/write of the column is best-effort so the code also
 * works before the migration that adds the column has been applied.
 */

export type CheckpointContextMessage = {
  id: string;
  role: string;
  content: string | null;
  parts: unknown;
  created_at: string;
};

export type CheckpointContextMemory = {
  id: string;
  agent_id: string;
  kind: string;
  memory_type: string | null;
  content: string;
  importance: number;
  created_at: string;
};

export type CheckpointContextSnapshot = {
  v: 2;
  captured_at: string;
  prompt_excerpt: string | null;
  messages: CheckpointContextMessage[];
  memories: CheckpointContextMemory[];
};

export type CheckpointContextSummary = {
  has_context: boolean;
  message_count: number;
  memory_count: number;
  prompt_excerpt: string | null;
};

const MAX_MESSAGES = 300;
const MAX_MEMORIES = 300;
const MAX_PARTS_CHARS = 100_000;

export function isCheckpointContextSnapshot(raw: unknown): raw is CheckpointContextSnapshot {
  if (!raw || typeof raw !== "object") return false;
  const s = raw as Partial<CheckpointContextSnapshot>;
  return s.v === 2 && Array.isArray(s.messages) && Array.isArray(s.memories);
}

export function summarizeCheckpointContext(raw: unknown): CheckpointContextSummary {
  if (!isCheckpointContextSnapshot(raw)) {
    return { has_context: false, message_count: 0, memory_count: 0, prompt_excerpt: null };
  }
  return {
    has_context: true,
    message_count: raw.messages.length,
    memory_count: raw.memories.length,
    prompt_excerpt: raw.prompt_excerpt ?? null,
  };
}

function guardParts(parts: unknown): unknown {
  if (parts == null) return null;
  try {
    return JSON.stringify(parts).length > MAX_PARTS_CHARS ? null : parts;
  } catch {
    return null;
  }
}

/**
 * Captures the conversation + memory state for a project/user right now.
 * Returns null on any failure — a checkpoint without context is still a valid
 * (files-only) checkpoint, so capture must never break checkpoint creation.
 */
export async function captureCheckpointContext(
  supabase: SupabaseClient<any>,
  args: { projectId: string; userId: string },
): Promise<CheckpointContextSnapshot | null> {
  try {
    const [{ data: msgRows }, { data: memRows }] = await Promise.all([
      supabase
        .from("messages")
        .select("id, role, content, parts, created_at")
        .eq("project_id", args.projectId)
        .eq("user_id", args.userId)
        .in("role", ["user", "assistant"])
        .order("created_at", { ascending: true })
        .limit(MAX_MESSAGES),
      supabase
        .from("agent_memory")
        .select("id, agent_id, kind, memory_type, content, importance, created_at")
        .eq("user_id", args.userId)
        .order("created_at", { ascending: true })
        .limit(MAX_MEMORIES),
    ]);

    const messages: CheckpointContextMessage[] = (msgRows ?? []).map((m: any) => ({
      id: m.id,
      role: m.role,
      content: m.content ?? null,
      parts: guardParts(m.parts),
      created_at: m.created_at,
    }));
    const memories: CheckpointContextMemory[] = (memRows ?? []).map((m: any) => ({
      id: m.id,
      agent_id: m.agent_id,
      kind: m.kind ?? "note",
      memory_type: m.memory_type ?? null,
      content: m.content ?? "",
      importance: typeof m.importance === "number" ? m.importance : 1,
      created_at: m.created_at,
    }));

    const lastUser = [...messages].reverse().find((m) => m.role === "user" && m.content);
    return {
      v: 2,
      captured_at: new Date().toISOString(),
      prompt_excerpt: lastUser?.content ? lastUser.content.slice(0, 140) : null,
      messages,
      memories,
    };
  } catch {
    return null;
  }
}

/**
 * Restores conversation + memory to the snapshot state:
 *   - conversation: user/assistant messages created after the checkpoint are
 *     deleted; snapshot messages that no longer exist are re-inserted with
 *     their original ids/timestamps. File rows (role "file") are never touched
 *     here — file restore keeps its existing behaviour.
 *   - memory: rows that are not in the snapshot are deleted; snapshot rows
 *     that no longer exist are re-inserted.
 */
export async function restoreCheckpointContext(
  supabase: SupabaseClient<any>,
  args: {
    projectId: string;
    userId: string;
    checkpointCreatedAt: string;
    snapshot: CheckpointContextSnapshot;
  },
): Promise<{ messages: number; memories: number }> {
  const { snapshot } = args;

  // --- Conversation ---
  await supabase
    .from("messages")
    .delete()
    .eq("project_id", args.projectId)
    .eq("user_id", args.userId)
    .in("role", ["user", "assistant"])
    .gt("created_at", args.checkpointCreatedAt);

  if (snapshot.messages.length > 0) {
    const { data: existing } = await supabase
      .from("messages")
      .select("id")
      .eq("project_id", args.projectId)
      .eq("user_id", args.userId)
      .in(
        "id",
        snapshot.messages.map((m) => m.id),
      );
    const existingIds = new Set((existing ?? []).map((r: any) => r.id));
    const missing = snapshot.messages.filter((m) => !existingIds.has(m.id));
    if (missing.length > 0) {
      await supabase.from("messages").insert(
        missing.map((m) => ({
          id: m.id,
          project_id: args.projectId,
          user_id: args.userId,
          role: m.role,
          content: m.content,
          parts: (m.parts ?? null) as never,
          created_at: m.created_at,
        })),
      );
    }
  }

  // --- Agent memory ---
  const snapshotMemoryIds = snapshot.memories.map((m) => m.id);
  let deleteQuery = supabase.from("agent_memory").delete().eq("user_id", args.userId);
  if (snapshotMemoryIds.length > 0) {
    deleteQuery = deleteQuery.not("id", "in", `(${snapshotMemoryIds.join(",")})`);
  }
  await deleteQuery;

  if (snapshot.memories.length > 0) {
    const { data: existing } = await supabase
      .from("agent_memory")
      .select("id")
      .eq("user_id", args.userId)
      .in("id", snapshotMemoryIds);
    const existingIds = new Set((existing ?? []).map((r: any) => r.id));
    const missing = snapshot.memories.filter((m) => !existingIds.has(m.id));
    if (missing.length > 0) {
      await supabase.from("agent_memory").insert(
        missing.map((m) => ({
          id: m.id,
          agent_id: m.agent_id,
          user_id: args.userId,
          kind: m.kind,
          memory_type: m.memory_type,
          content: m.content,
          importance: m.importance,
          created_at: m.created_at,
        })),
      );
    }
  }

  return { messages: snapshot.messages.length, memories: snapshot.memories.length };
}
