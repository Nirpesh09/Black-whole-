-- Auto-router bookkeeping on agent runs (redesign slice 2 + credits groundwork).
-- route_class records WHICH CLASS served a run (ask|edit|build|deep|game) —
-- never a model or provider name. credits_* columns are written by the
-- credits slice; they land here so the migration train stays single-purpose.
ALTER TABLE public.agent_runs
  ADD COLUMN IF NOT EXISTS route_class TEXT,
  ADD COLUMN IF NOT EXISTS credits_reserved INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS credits_state TEXT NOT NULL DEFAULT 'none'
    CHECK (credits_state IN ('none', 'reserved', 'settled', 'refunded'));
