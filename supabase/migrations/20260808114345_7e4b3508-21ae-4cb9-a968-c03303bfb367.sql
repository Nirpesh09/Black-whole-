CREATE TABLE public.github_connections (
  user_id UUID PRIMARY KEY,
  access_token TEXT NOT NULL,
  username TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.github_connections TO service_role;
ALTER TABLE public.github_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service role only" ON public.github_connections FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE TRIGGER github_connections_updated_at BEFORE UPDATE ON public.github_connections FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS github_repo TEXT,
  ADD COLUMN IF NOT EXISTS github_sync BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS github_last_push_at TIMESTAMPTZ;