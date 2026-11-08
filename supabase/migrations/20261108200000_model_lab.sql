-- Model Lab — temporary surface for the in-house models.
--
-- One row per training run. Metrics and sample generations are written by the
-- training pipeline (service role only); the page reads them publicly so the
-- owner can inspect a run from any device without a login round trip.
-- Delete this table and the page together when the lab is retired.

CREATE TABLE IF NOT EXISTS public.model_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  params BIGINT NOT NULL DEFAULT 0,
  steps INTEGER NOT NULL DEFAULT 0,
  val_loss DOUBLE PRECISION,
  val_perplexity DOUBLE PRECISION,
  status TEXT NOT NULL DEFAULT 'done' CHECK (status IN ('running', 'done', 'failed')),
  device TEXT,
  vocab INTEGER,
  notes TEXT,
  history JSONB NOT NULL DEFAULT '[]'::jsonb,
  samples JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.model_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "model runs are readable" ON public.model_runs;
CREATE POLICY "model runs are readable"
  ON public.model_runs FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON public.model_runs TO anon, authenticated;

CREATE INDEX IF NOT EXISTS model_runs_created_idx
  ON public.model_runs (created_at DESC);
