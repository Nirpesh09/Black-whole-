CREATE TABLE public.user_provider_connections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  provider TEXT NOT NULL,
  label TEXT,
  base_url TEXT,
  api_format TEXT NOT NULL DEFAULT 'openai',
  encrypted_key TEXT NOT NULL,
  key_hint TEXT,
  verified_at TIMESTAMP WITH TIME ZONE,
  last_error TEXT,
  available_models JSONB NOT NULL DEFAULT '[]'::jsonb,
  usage JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider, label)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_provider_connections TO authenticated;
GRANT ALL ON public.user_provider_connections TO service_role;
ALTER TABLE public.user_provider_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own provider connections"
  ON public.user_provider_connections FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.vercel_connections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users ON DELETE CASCADE,
  encrypted_token TEXT NOT NULL,
  team_id TEXT,
  account_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.vercel_connections TO authenticated;
GRANT ALL ON public.vercel_connections TO service_role;
ALTER TABLE public.vercel_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own Vercel connection"
  ON public.vercel_connections FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.vercel_oauth_states (
  state TEXT NOT NULL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
GRANT ALL ON public.vercel_oauth_states TO service_role;
ALTER TABLE public.vercel_oauth_states ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS vercel_project_id TEXT;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS vercel_url TEXT;