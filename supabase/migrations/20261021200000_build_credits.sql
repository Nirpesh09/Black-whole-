-- Build credits core (redesign slice 4).
--
-- One money system: agent runs reserve credits at creation, settle on
-- success, refund on failure. Monthly plan allotments (Free 25 / Pro 300 /
-- Premium 1000 — passed in from src/lib/credits.server.ts) are reconciled
-- on use: when the stored period rolls over, the balance is topped UP to
-- the allotment only if it is below it — purchased top-ups are never
-- clawed back. The platform owner is unlimited and never charged.
--
-- All functions are SECURITY DEFINER and refuse to act for another user
-- when called with a user JWT (service_role calls pass through).

ALTER TABLE public.credits ADD COLUMN IF NOT EXISTS build_period TEXT;
ALTER TABLE public.credit_ledger ADD COLUMN IF NOT EXISTS run_id UUID;
ALTER TABLE public.credit_ledger ADD COLUMN IF NOT EXISTS kind TEXT;

-- Reconcile the monthly allotment; returns the current balance.
CREATE OR REPLACE FUNCTION public.bw_reconcile_build_credits(
  p_user_id UUID,
  p_allotment INTEGER
) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_balance INTEGER;
  v_period TEXT;
  v_now TEXT := to_char(now(), 'YYYY-MM');
BEGIN
  IF auth.role() = 'authenticated' AND auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  INSERT INTO public.credits (user_id, balance)
  VALUES (p_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT balance, build_period INTO v_balance, v_period
  FROM public.credits WHERE user_id = p_user_id FOR UPDATE;

  IF v_period IS DISTINCT FROM v_now THEN
    IF v_balance < p_allotment THEN
      INSERT INTO public.credit_ledger (user_id, delta, reason, kind)
      VALUES (p_user_id, p_allotment - v_balance, 'Monthly credits', 'grant');
      v_balance := p_allotment;
    END IF;
    UPDATE public.credits
    SET balance = v_balance, build_period = v_now
    WHERE user_id = p_user_id;
  END IF;
  RETURN v_balance;
END $$;

-- Reserve p_amount against a run. Returns FALSE only when the balance is
-- genuinely insufficient; the owner always succeeds and is never charged.
CREATE OR REPLACE FUNCTION public.bw_reserve_credits(
  p_user_id UUID,
  p_run_id UUID,
  p_amount INTEGER,
  p_allotment INTEGER,
  p_reason TEXT
) RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_balance INTEGER;
BEGIN
  IF auth.role() = 'authenticated' AND auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF p_amount <= 0 THEN RETURN TRUE; END IF;

  IF EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = p_user_id) THEN
    UPDATE public.agent_runs
    SET credits_reserved = 0, credits_state = 'none'
    WHERE id = p_run_id;
    RETURN TRUE;
  END IF;

  v_balance := public.bw_reconcile_build_credits(p_user_id, p_allotment);

  UPDATE public.credits
  SET balance = balance - p_amount
  WHERE user_id = p_user_id AND balance >= p_amount
  RETURNING balance INTO v_balance;
  IF NOT FOUND THEN RETURN FALSE; END IF;

  INSERT INTO public.credit_ledger (user_id, delta, reason, kind, run_id)
  VALUES (p_user_id, -p_amount, p_reason, 'reserve', p_run_id);
  UPDATE public.agent_runs
  SET credits_reserved = p_amount, credits_state = 'reserved'
  WHERE id = p_run_id;
  RETURN TRUE;
END $$;

-- Settle a reserved run (it completed). Idempotent via the state flip.
CREATE OR REPLACE FUNCTION public.bw_settle_credits(
  p_user_id UUID,
  p_run_id UUID
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.role() = 'authenticated' AND auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  UPDATE public.agent_runs
  SET credits_state = 'settled'
  WHERE id = p_run_id AND user_id = p_user_id AND credits_state = 'reserved';
  IF FOUND THEN
    INSERT INTO public.credit_ledger (user_id, delta, reason, kind, run_id)
    VALUES (p_user_id, 0, 'Build completed', 'settle', p_run_id);
  END IF;
END $$;

-- Refund a reserved run (it failed). Idempotent via the state flip: the
-- guarded UPDATE matches only a still-reserved run, so a second call (or a
-- settle racing it) can never refund twice.
CREATE OR REPLACE FUNCTION public.bw_refund_credits(
  p_user_id UUID,
  p_run_id UUID
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_amount INTEGER;
BEGIN
  IF auth.role() = 'authenticated' AND auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  UPDATE public.agent_runs
  SET credits_state = 'refunded'
  WHERE id = p_run_id AND user_id = p_user_id AND credits_state = 'reserved'
  RETURNING credits_reserved INTO v_amount;
  IF NOT FOUND OR v_amount IS NULL OR v_amount = 0 THEN RETURN; END IF;

  UPDATE public.credits
  SET balance = balance + v_amount
  WHERE user_id = p_user_id;
  INSERT INTO public.credit_ledger (user_id, delta, reason, kind, run_id)
  VALUES (p_user_id, v_amount, 'Refund — build failed', 'refund', p_run_id);
END $$;

GRANT EXECUTE ON FUNCTION public.bw_reconcile_build_credits(UUID, INTEGER)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bw_reserve_credits(UUID, UUID, INTEGER, INTEGER, TEXT)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bw_settle_credits(UUID, UUID)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bw_refund_credits(UUID, UUID)
  TO authenticated, service_role;
