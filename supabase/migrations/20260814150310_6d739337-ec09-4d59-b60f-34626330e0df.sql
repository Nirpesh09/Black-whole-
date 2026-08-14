-- 1. Onboarding fields on profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS user_role TEXT,
  ADD COLUMN IF NOT EXISTS referral_source TEXT,
  ADD COLUMN IF NOT EXISTS referral_source_other TEXT,
  ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ;

-- 2. Admin login log
CREATE TABLE IF NOT EXISTS public.admin_login_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  email TEXT,
  ip_address TEXT,
  user_agent TEXT,
  outcome TEXT NOT NULL,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.admin_login_log TO authenticated;
GRANT ALL ON public.admin_login_log TO service_role;
ALTER TABLE public.admin_login_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read admin login log"
  ON public.admin_login_log FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE INDEX IF NOT EXISTS admin_login_log_created_idx ON public.admin_login_log (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_login_log_ip_idx ON public.admin_login_log (ip_address, created_at DESC);

-- 3. Admin IP blocks
CREATE TABLE IF NOT EXISTS public.admin_ip_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_address TEXT NOT NULL UNIQUE,
  blocked_until TIMESTAMPTZ NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.admin_ip_blocks TO authenticated;
GRANT ALL ON public.admin_ip_blocks TO service_role;
ALTER TABLE public.admin_ip_blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read ip blocks"
  ON public.admin_ip_blocks FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- 4. MFA recovery codes (hashed, single use)
CREATE TABLE IF NOT EXISTS public.mfa_recovery_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  code_hash TEXT NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.mfa_recovery_codes TO authenticated;
GRANT ALL ON public.mfa_recovery_codes TO service_role;
ALTER TABLE public.mfa_recovery_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can see their own recovery codes"
  ON public.mfa_recovery_codes FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS mfa_recovery_codes_user_idx ON public.mfa_recovery_codes (user_id);

-- 5. Failed login attempts / account lockout
CREATE TABLE IF NOT EXISTS public.login_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  ip_address TEXT,
  successful BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.login_attempts TO service_role;
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read login attempts"
  ON public.login_attempts FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
GRANT SELECT ON public.login_attempts TO authenticated;
CREATE INDEX IF NOT EXISTS login_attempts_email_idx ON public.login_attempts (lower(email), created_at DESC);