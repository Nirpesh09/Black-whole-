-- Checkpoints v2: store the conversation + agent-memory snapshot taken at
-- checkpoint time, next to the existing file/HTML snapshot.
-- Shape (written by src/lib/checkpoint-context.server.ts):
--   { "v": 2, "captured_at": timestamptz, "prompt_excerpt": text|null,
--     "messages": [ { id, role, content, parts, created_at } ],
--     "memories": [ { id, agent_id, kind, memory_type, content, importance, created_at } ] }
-- NULL on rows created before this migration (or by older code): those
-- checkpoints restore files/preview only, exactly as before.

alter table public.project_checkpoints
  add column if not exists context_snapshot jsonb;
