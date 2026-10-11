CREATE TABLE IF NOT EXISTS public.user_ai_instructions (
  user_id uuid PRIMARY KEY,
  instructions text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_ai_instructions TO authenticated;
GRANT ALL ON public.user_ai_instructions TO service_role;
ALTER TABLE public.user_ai_instructions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own AI instructions" ON public.user_ai_instructions;
CREATE POLICY "Users manage own AI instructions" ON public.user_ai_instructions FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);