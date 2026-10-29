CREATE TABLE public.agent_user_profile (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'preference' CHECK (kind IN ('preference','rule','lesson')),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 500),
  source text NOT NULL DEFAULT 'user' CHECK (source IN ('user','agent')),
  confidence real NOT NULL DEFAULT 1 CHECK (confidence >= 0 AND confidence <= 1),
  approved boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agent_user_profile_user_idx ON public.agent_user_profile(user_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_user_profile TO authenticated;
GRANT ALL ON public.agent_user_profile TO service_role;
ALTER TABLE public.agent_user_profile ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own rows select" ON public.agent_user_profile FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own rows insert" ON public.agent_user_profile FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own rows update" ON public.agent_user_profile FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own rows delete" ON public.agent_user_profile FOR DELETE TO authenticated USING (auth.uid() = user_id);