-- BYOK opt-in (redesign slice 6). Using your own provider keys for builds
-- is an explicit Settings choice, never a silent default: profiles gains
-- byok_enabled (default OFF). When off, runs are served by Black Whole's
-- routed pools and charged in build credits; when on, a run that names one
-- of the user's provider connections runs on their key and is not charged.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS byok_enabled BOOLEAN NOT NULL DEFAULT false;
