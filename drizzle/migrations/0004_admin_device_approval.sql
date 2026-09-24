ALTER TABLE public.admin_known_devices
  ADD COLUMN IF NOT EXISTS approved boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;
UPDATE public.admin_known_devices SET approved = true, approved_at = now() WHERE approved = false;