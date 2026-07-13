-- Enums
DO $$ BEGIN
  CREATE TYPE public.account_status AS ENUM ('active','suspended','banned');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.fraud_status AS ENUM ('pending','legitimate','banned');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 1) account_moderation
CREATE TABLE public.account_moderation (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  status public.account_status NOT NULL DEFAULT 'active',
  suspended_until TIMESTAMPTZ,
  reason TEXT,
  auto_unsuspend BOOLEAN NOT NULL DEFAULT true,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.account_moderation TO authenticated;
GRANT ALL ON public.account_moderation TO service_role;
ALTER TABLE public.account_moderation ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own moderation" ON public.account_moderation
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins read all moderation" ON public.account_moderation
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins write moderation" ON public.account_moderation
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 2) admin_audit_log
CREATE TABLE public.admin_audit_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  admin_id UUID NOT NULL,
  action TEXT NOT NULL,
  target_user_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.admin_audit_log TO authenticated;
GRANT ALL ON public.admin_audit_log TO service_role;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read audit log" ON public.admin_audit_log
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins insert audit log" ON public.admin_audit_log
  FOR INSERT WITH CHECK (public.has_role(auth.uid(), 'admin') AND admin_id = auth.uid());

-- 3) activity_log
CREATE TABLE public.activity_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID,
  action_type TEXT NOT NULL,
  ip TEXT,
  country TEXT,
  user_agent TEXT,
  success BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.activity_log TO authenticated;
GRANT ALL ON public.activity_log TO service_role;
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users insert own activity" ON public.activity_log
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users read own activity" ON public.activity_log
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins read all activity" ON public.activity_log
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
CREATE INDEX activity_log_user_created_idx ON public.activity_log (user_id, created_at DESC);
CREATE INDEX activity_log_action_idx ON public.activity_log (action_type, created_at DESC);

-- 4) fraud_flags
CREATE TABLE public.fraud_flags (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  rule TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium',
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  status public.fraud_status NOT NULL DEFAULT 'pending',
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.fraud_flags TO authenticated;
GRANT ALL ON public.fraud_flags TO service_role;
ALTER TABLE public.fraud_flags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage fraud flags" ON public.fraud_flags
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 5) warp_master_log
CREATE TABLE public.warp_master_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  command TEXT NOT NULL,
  change_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  commit_hash TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.warp_master_log TO authenticated;
GRANT ALL ON public.warp_master_log TO service_role;
ALTER TABLE public.warp_master_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage warp master log" ON public.warp_master_log
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- updated_at trigger for account_moderation
CREATE TRIGGER update_account_moderation_updated_at
  BEFORE UPDATE ON public.account_moderation
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed: grant admin to the owner account if it exists.
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::public.app_role FROM auth.users WHERE email = 'parulnirpesh@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;