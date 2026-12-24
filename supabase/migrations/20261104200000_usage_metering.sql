-- Usage metering — the step-level half of the credit system.
--
-- The class price (reserve at run creation) pays for STARTING a run. This adds
-- the part that follows the work: how much the agent actually did. Each charge
-- carries a stable step key, and (run_id, step_key) is unique, so a retried
-- drain, a resumed run, or a duplicate webhook can never charge the same work
-- twice.
--
-- Silent by design: charges land in the ledger, never in the chat. Fail-open:
-- a metering error never blocks or fails a run.

CREATE TABLE IF NOT EXISTS public.usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  run_id UUID,
  step_key TEXT NOT NULL,
  units INTEGER NOT NULL CHECK (units >= 0),
  charged INTEGER NOT NULL DEFAULT 0 CHECK (charged >= 0),
  reason TEXT,
  tier TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (run_id, step_key)
);

CREATE INDEX IF NOT EXISTS usage_events_user_created_idx
  ON public.usage_events (user_id, created_at DESC);

ALTER TABLE public.usage_events ENABLE ROW LEVEL SECURITY;

-- Users can read their own metered usage. Only the service role writes.
DROP POLICY IF EXISTS "usage_events read own" ON public.usage_events;
CREATE POLICY "usage_events read own"
  ON public.usage_events FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Charge one metered step. Idempotent per (run_id, step_key).
-- Returns the number of credits actually charged (0 when already charged,
-- when the user is the platform owner, or when the balance is empty).
CREATE OR REPLACE FUNCTION public.bw_meter_usage(
  p_user_id UUID,
  p_run_id UUID,
  p_step_key TEXT,
  p_units INTEGER,
  p_reason TEXT DEFAULT NULL,
  p_tier TEXT DEFAULT NULL,
  p_allotment INTEGER DEFAULT 0
) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_units INTEGER := GREATEST(COALESCE(p_units, 0), 0);
  v_balance INTEGER;
  v_charged INTEGER := 0;
BEGIN
  IF v_units = 0 THEN RETURN 0; END IF;

  IF EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = p_user_id) THEN
    INSERT INTO public.usage_events (user_id, run_id, step_key, units, charged, reason, tier)
    VALUES (p_user_id, p_run_id, p_step_key, v_units, 0, p_reason, p_tier)
    ON CONFLICT (run_id, step_key) DO NOTHING;
    RETURN 0;
  END IF;

  -- Claim the step first: the unique key is the idempotency guard, so two
  -- concurrent drains of the same run cannot both charge.
  INSERT INTO public.usage_events (user_id, run_id, step_key, units, charged, reason, tier)
  VALUES (p_user_id, p_run_id, p_step_key, v_units, 0, p_reason, p_tier)
  ON CONFLICT (run_id, step_key) DO NOTHING;
  IF NOT FOUND THEN RETURN 0; END IF;

  -- Never let a metered step push a balance negative: charge what is left.
  SELECT GREATEST(public.bw_reconcile_build_credits(p_user_id, p_allotment), 0)
    INTO v_balance;
  v_charged := LEAST(v_units, v_balance);

  IF v_charged > 0 THEN
    UPDATE public.credits
      SET balance = GREATEST(balance - v_charged, 0)
      WHERE user_id = p_user_id;
    INSERT INTO public.credit_ledger (user_id, delta, reason, kind, run_id)
    VALUES (p_user_id, -v_charged, COALESCE(p_reason, 'Usage'), 'usage', p_run_id);
  END IF;

  UPDATE public.usage_events SET charged = v_charged
    WHERE user_id = p_user_id AND step_key = p_step_key
      AND run_id IS NOT DISTINCT FROM p_run_id;

  RETURN v_charged;
END $$;

GRANT SELECT ON public.usage_events TO authenticated;
REVOKE ALL ON FUNCTION public.bw_meter_usage(UUID, UUID, TEXT, INTEGER, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_meter_usage(UUID, UUID, TEXT, INTEGER, TEXT, TEXT, INTEGER)
  TO service_role;
