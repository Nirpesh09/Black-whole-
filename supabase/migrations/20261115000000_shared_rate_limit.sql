-- Shared rate-limit counters (pre-launch audit 6.1).
--
-- The in-process limiter could not hold a global budget: every instance kept
-- its own map and a restart cleared it. This moves the count into Postgres so
-- login, signup, AI calls and uploads are limited per IP *and* per account
-- across all instances.
--
-- Apply by hand in Lovable Cloud -> SQL editor (repo migrations are not
-- auto-applied), then publish. Until it exists the app stays on the
-- in-memory limiter and logs one warning per scope.

CREATE TABLE IF NOT EXISTS public.rate_limit_hits (
  key TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (key, window_start)
);

ALTER TABLE public.rate_limit_hits ENABLE ROW LEVEL SECURITY;

-- No client ever reads or writes this table. Only the service role does.
DROP POLICY IF EXISTS "rate limits are service role only" ON public.rate_limit_hits;
CREATE POLICY "rate limits are service role only" ON public.rate_limit_hits
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON TABLE public.rate_limit_hits FROM anon, authenticated;

CREATE INDEX IF NOT EXISTS rate_limit_hits_window_idx
  ON public.rate_limit_hits (window_start);

-- One atomic increment, returns the new count.
CREATE OR REPLACE FUNCTION public.bw_rate_limit_hit(p_key TEXT, p_window_ms BIGINT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w TIMESTAMPTZ;
  c INTEGER;
BEGIN
  IF p_window_ms IS NULL OR p_window_ms < 1000 THEN
    p_window_ms := 60000;
  END IF;
  w := to_timestamp(floor(extract(epoch FROM now()) * 1000 / p_window_ms) * p_window_ms / 1000);
  INSERT INTO public.rate_limit_hits AS r (key, window_start, hits)
  VALUES (left(p_key, 200), w, 1)
  ON CONFLICT (key, window_start)
    DO UPDATE SET hits = r.hits + 1, updated_at = now()
  RETURNING r.hits INTO c;
  RETURN c;
END
$$;

REVOKE ALL ON FUNCTION public.bw_rate_limit_hit(TEXT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_rate_limit_hit(TEXT, BIGINT) TO service_role;

-- Housekeeping: drop windows older than a day. Called by the agent scheduler
-- sweep, and harmless when it has nothing to do.
CREATE OR REPLACE FUNCTION public.bw_rate_limit_sweep()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  removed INTEGER;
BEGIN
  DELETE FROM public.rate_limit_hits WHERE window_start < now() - INTERVAL '1 day';
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END
$$;

REVOKE ALL ON FUNCTION public.bw_rate_limit_sweep() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_rate_limit_sweep() TO service_role;
