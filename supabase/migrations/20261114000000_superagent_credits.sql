-- Superagent normal-credit charges (Auto sends).
--
-- Superagent sends have no agent_runs row, so the bw_*_credits RPCs
-- cannot settle/refund them: bw_refund_credits reads the reserved amount
-- from agent_runs.credits_reserved, and bw_settle_credits flips
-- agent_runs.credits_state — neither exists for a Superagent send. These
-- three functions mirror the bw_* trio but key the reservation to a fresh
-- charge id recorded in credit_ledger (kind='reserve', run_id=<charge id>)
-- instead of an agent_runs row. The build path is untouched.
--
-- Only AUTO sends are charged here: a Fable pick pays Fable credit only
-- (recordFableUsage) and never calls these. Prices are the existing
-- ROUTE_PRICES (ask 1 / edit 1 / build 2 / deep 4 / game 2) — no price
-- changes. The platform owner is unlimited and never charged, same as
-- the build path. All functions are SECURITY DEFINER and refuse to act
-- for another user when called with a user JWT (service_role calls pass
-- through).

ALTER TABLE public.credit_ledger ADD COLUMN IF NOT EXISTS run_id UUID;
ALTER TABLE public.credit_ledger ADD COLUMN IF NOT EXISTS kind TEXT;

-- Reserve p_amount against a Superagent send. Returns FALSE only when
-- the balance is genuinely insufficient; the owner always succeeds and
-- is never charged.
CREATE OR REPLACE FUNCTION public.bw_reserve_superagent_credits(
  p_user_id UUID,
  p_charge_id UUID,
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
    RETURN TRUE;
  END IF;

  v_balance := public.bw_reconcile_build_credits(p_user_id, p_allotment);

  UPDATE public.credits
  SET balance = balance - p_amount
  WHERE user_id = p_user_id AND balance >= p_amount
  RETURNING balance INTO v_balance;
  IF NOT FOUND THEN RETURN FALSE; END IF;

  INSERT INTO public.credit_ledger (user_id, delta, reason, kind, run_id)
  VALUES (p_user_id, -p_amount, p_reason, 'reserve', p_charge_id);
  RETURN TRUE;
END $$;

-- Settle a reserved Superagent send (it completed). Idempotent: the
-- settle row is written only when a reserve row exists for this charge
-- and no settle/refund row exists yet, so a second call (or a refund
-- racing it) can never settle twice.
CREATE OR REPLACE FUNCTION public.bw_settle_superagent_credits(
  p_user_id UUID,
  p_charge_id UUID
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.role() = 'authenticated' AND auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.credit_ledger
    WHERE user_id = p_user_id AND run_id = p_charge_id AND kind = 'reserve'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.credit_ledger
    WHERE user_id = p_user_id AND run_id = p_charge_id AND kind IN ('settle', 'refund')
  ) THEN
    INSERT INTO public.credit_ledger (user_id, delta, reason, kind, run_id)
    VALUES (p_user_id, 0, 'Superagent chat completed', 'settle', p_charge_id);
  END IF;
END $$;

-- Refund a reserved Superagent send (it failed). Idempotent: the refund
-- amount comes from the ledger reserve row, and the refund row is
-- written only when no settle/refund row exists yet, so a second call
-- (or a settle racing it) can never refund twice.
CREATE OR REPLACE FUNCTION public.bw_refund_superagent_credits(
  p_user_id UUID,
  p_charge_id UUID
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_amount INTEGER;
BEGIN
  IF auth.role() = 'authenticated' AND auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  SELECT delta INTO v_amount
  FROM public.credit_ledger
  WHERE user_id = p_user_id AND run_id = p_charge_id AND kind = 'reserve'
  LIMIT 1;
  IF NOT FOUND OR v_amount IS NULL OR v_amount >= 0 THEN RETURN; END IF;
  IF EXISTS (
    SELECT 1 FROM public.credit_ledger
    WHERE user_id = p_user_id AND run_id = p_charge_id AND kind IN ('settle', 'refund')
  ) THEN RETURN; END IF;

  UPDATE public.credits
  SET balance = balance - v_amount
  WHERE user_id = p_user_id;
  INSERT INTO public.credit_ledger (user_id, delta, reason, kind, run_id)
  VALUES (p_user_id, -v_amount, 'Refund — Superagent chat failed', 'refund', p_charge_id);
END $$;

GRANT EXECUTE ON FUNCTION public.bw_reserve_superagent_credits(UUID, UUID, INTEGER, INTEGER, TEXT)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bw_settle_superagent_credits(UUID, UUID)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bw_refund_superagent_credits(UUID, UUID)
  TO authenticated, service_role;
