CREATE TABLE public.agent_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'user',
  content text,
  tool_calls jsonb NOT NULL DEFAULT '[]'::jsonb,
  reasoning_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  mentioned_project_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_messages TO authenticated;
GRANT ALL ON public.agent_messages TO service_role;
ALTER TABLE public.agent_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own agent messages" ON public.agent_messages
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX idx_agent_messages_agent ON public.agent_messages(agent_id, created_at);

CREATE TABLE public.agent_generated_sites (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  agent_id uuid REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id uuid,
  prompt text NOT NULL,
  generated_code text NOT NULL,
  code_type text NOT NULL DEFAULT 'html',
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_generated_sites TO authenticated;
GRANT ALL ON public.agent_generated_sites TO service_role;
ALTER TABLE public.agent_generated_sites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users access own generated sites" ON public.agent_generated_sites
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX idx_agent_generated_sites_agent ON public.agent_generated_sites(agent_id, created_at);