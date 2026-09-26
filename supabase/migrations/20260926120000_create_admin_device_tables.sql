-- ============================================================
-- Create admin_known_devices and admin_step_up tables.
-- Used by src/lib/admin-device.server.ts for the admin console's
-- device trust gate and emailed step-up verification. Both tables
-- are only ever read/written via the service-role client, so RLS
-- denies all access to anon/authenticated and relies on the
-- service role bypassing RLS entirely.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.admin_known_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  fingerprint_hash text not null,
  label text,
  ip text,
  country text,
  approved boolean not null default false,
  approved_by uuid,
  approved_at timestamptz,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (user_id, fingerprint_hash)
);

ALTER TABLE public.admin_known_devices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "No client access to admin_known_devices" ON public.admin_known_devices;
CREATE POLICY "No client access to admin_known_devices"
  ON public.admin_known_devices
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

CREATE TABLE IF NOT EXISTS public.admin_step_up (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  fingerprint_hash text not null,
  reason text not null,
  ip text,
  expires_at timestamptz not null,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

ALTER TABLE public.admin_step_up ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "No client access to admin_step_up" ON public.admin_step_up;
CREATE POLICY "No client access to admin_step_up"
  ON public.admin_step_up
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);
