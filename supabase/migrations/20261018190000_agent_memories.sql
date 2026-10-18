-- Agent memory (Base44-style durable facts).
--
-- The project agent can save durable facts about the user and their business
-- (brand, preferences, goals, decisions) with the save_memory tool. Memories
-- are injected into the system prompt of every future run so the agent
-- remembers across sessions without asking again. Row-level security keeps
-- every user strictly scoped to their own memories.

CREATE TABLE IF NOT EXISTS public.agent_memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'fact'
    CHECK (kind IN ('fact', 'preference', 'instruction', 'decision')),
  content text NOT NULL CHECK (length(content) BETWEEN 4 AND 600),
  created_date timestamptz NOT NULL DEFAULT now(),
  updated_date timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agent_memories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own memories readable" ON public.agent_memories;
CREATE POLICY "own memories readable" ON public.agent_memories
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "own memories insertable" ON public.agent_memories;
CREATE POLICY "own memories insertable" ON public.agent_memories
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "own memories updatable" ON public.agent_memories;
CREATE POLICY "own memories updatable" ON public.agent_memories
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "own memories deletable" ON public.agent_memories;
CREATE POLICY "own memories deletable" ON public.agent_memories
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_agent_memories_user_created
  ON public.agent_memories (user_id, created_date DESC);
