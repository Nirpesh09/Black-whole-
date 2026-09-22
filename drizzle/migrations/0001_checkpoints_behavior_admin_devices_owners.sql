-- A12: real project checkpoints with rollback snapshots
CREATE TABLE IF NOT EXISTS public.project_checkpoints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  message_id text,
  summary text NOT NULL,
  screenshot_url text,
  files_changed jsonb NOT NULL DEFAULT '[]'::jsonb,
  html_snapshot text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_checkpoints TO authenticated;
GRANT ALL ON public.project_checkpoints TO service_role;
ALTER TABLE public.project_checkpoints ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own checkpoints" ON public.project_checkpoints
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS project_checkpoints_project_idx
  ON public.project_checkpoints (project_id, created_at DESC);

-- D1: real behaviour events
CREATE TABLE IF NOT EXISTS public.user_behavior_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  event_type text NOT NULL,
  event_target text,
  project_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.user_behavior_events TO authenticated;
GRANT ALL ON public.user_behavior_events TO service_role;
ALTER TABLE public.user_behavior_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see own events" ON public.user_behavior_events
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own events" ON public.user_behavior_events
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS user_behavior_events_user_idx
  ON public.user_behavior_events (user_id, created_at DESC);

-- G2: known-good admin device fingerprints (service-role only surface)
CREATE TABLE IF NOT EXISTS public.admin_known_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  fingerprint_hash text NOT NULL,
  label text,
  ip text,
  country text,
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, fingerprint_hash)
);
GRANT ALL ON public.admin_known_devices TO service_role;
ALTER TABLE public.admin_known_devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own devices readable" ON public.admin_known_devices
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- G2/G3: pending step-up verifications
CREATE TABLE IF NOT EXISTS public.admin_step_up (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  fingerprint_hash text NOT NULL,
  reason text NOT NULL,
  ip text,
  verified_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_step_up TO service_role;
ALTER TABLE public.admin_step_up ENABLE ROW LEVEL SECURITY;

-- G4: real owner role, seeded in the database (never hardcoded in the frontend)
CREATE TABLE IF NOT EXISTS public.platform_owners (
  user_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_owners TO authenticated;
GRANT ALL ON public.platform_owners TO service_role;
ALTER TABLE public.platform_owners ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner sees own row" ON public.platform_owners
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.is_owner(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = _user_id)
$$;