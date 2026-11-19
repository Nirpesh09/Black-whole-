ALTER TABLE public.agent_runs
  ADD COLUMN IF NOT EXISTS route_class TEXT,
  ADD COLUMN IF NOT EXISTS credits_reserved INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS credits_state TEXT NOT NULL DEFAULT 'none'
    CHECK (credits_state IN ('none','reserved','settled','refunded'));
ALTER TABLE public.credits ADD COLUMN IF NOT EXISTS build_period TEXT;
ALTER TABLE public.credit_ledger ADD COLUMN IF NOT EXISTS run_id UUID;
ALTER TABLE public.credit_ledger ADD COLUMN IF NOT EXISTS kind TEXT;

CREATE OR REPLACE FUNCTION public.bw_reconcile_build_credits(p_user_id UUID, p_allotment INTEGER)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_balance INTEGER; v_period TEXT; v_now TEXT := to_char(now(),'YYYY-MM');
BEGIN
  INSERT INTO public.credits (user_id, balance) VALUES (p_user_id, 0) ON CONFLICT (user_id) DO NOTHING;
  SELECT balance, build_period INTO v_balance, v_period FROM public.credits WHERE user_id = p_user_id FOR UPDATE;
  IF v_period IS DISTINCT FROM v_now THEN
    IF v_balance < p_allotment THEN
      INSERT INTO public.credit_ledger (user_id, delta, reason, kind) VALUES (p_user_id, p_allotment - v_balance, 'Monthly credits', 'grant');
      v_balance := p_allotment;
    END IF;
    UPDATE public.credits SET balance = v_balance, build_period = v_now WHERE user_id = p_user_id;
  END IF;
  RETURN v_balance;
END $$;

CREATE OR REPLACE FUNCTION public.bw_reserve_credits(p_user_id UUID, p_run_id UUID, p_amount INTEGER, p_allotment INTEGER, p_reason TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_balance INTEGER;
BEGIN
  IF p_amount <= 0 THEN RETURN TRUE; END IF;
  IF EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = p_user_id) THEN
    UPDATE public.agent_runs SET credits_reserved = 0, credits_state = 'none' WHERE id = p_run_id;
    RETURN TRUE;
  END IF;
  v_balance := public.bw_reconcile_build_credits(p_user_id, p_allotment);
  UPDATE public.credits SET balance = balance - p_amount WHERE user_id = p_user_id AND balance >= p_amount RETURNING balance INTO v_balance;
  IF NOT FOUND THEN RETURN FALSE; END IF;
  INSERT INTO public.credit_ledger (user_id, delta, reason, kind, run_id) VALUES (p_user_id, -p_amount, p_reason, 'reserve', p_run_id);
  UPDATE public.agent_runs SET credits_reserved = p_amount, credits_state = 'reserved' WHERE id = p_run_id;
  RETURN TRUE;
END $$;

CREATE OR REPLACE FUNCTION public.bw_settle_credits(p_user_id UUID, p_run_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.agent_runs SET credits_state = 'settled' WHERE id = p_run_id AND user_id = p_user_id AND credits_state = 'reserved';
  IF FOUND THEN
    INSERT INTO public.credit_ledger (user_id, delta, reason, kind, run_id) VALUES (p_user_id, 0, 'Build completed', 'settle', p_run_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.bw_refund_credits(p_user_id UUID, p_run_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_amount INTEGER;
BEGIN
  UPDATE public.agent_runs SET credits_state = 'refunded' WHERE id = p_run_id AND user_id = p_user_id AND credits_state = 'reserved' RETURNING credits_reserved INTO v_amount;
  IF NOT FOUND OR v_amount IS NULL OR v_amount = 0 THEN RETURN; END IF;
  UPDATE public.credits SET balance = balance + v_amount WHERE user_id = p_user_id;
  INSERT INTO public.credit_ledger (user_id, delta, reason, kind, run_id) VALUES (p_user_id, v_amount, 'Refund — build failed', 'refund', p_run_id);
END $$;

CREATE OR REPLACE FUNCTION public.bw_reserve_superagent_credits(p_user_id UUID, p_charge_id UUID, p_amount INTEGER, p_allotment INTEGER, p_reason TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_balance INTEGER;
BEGIN
  IF p_amount <= 0 THEN RETURN TRUE; END IF;
  IF EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = p_user_id) THEN RETURN TRUE; END IF;
  v_balance := public.bw_reconcile_build_credits(p_user_id, p_allotment);
  UPDATE public.credits SET balance = balance - p_amount WHERE user_id = p_user_id AND balance >= p_amount RETURNING balance INTO v_balance;
  IF NOT FOUND THEN RETURN FALSE; END IF;
  INSERT INTO public.credit_ledger (user_id, delta, reason, kind, run_id) VALUES (p_user_id, -p_amount, p_reason, 'reserve', p_charge_id);
  RETURN TRUE;
END $$;

CREATE OR REPLACE FUNCTION public.bw_settle_superagent_credits(p_user_id UUID, p_charge_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.credit_ledger WHERE user_id = p_user_id AND run_id = p_charge_id AND kind = 'reserve')
     AND NOT EXISTS (SELECT 1 FROM public.credit_ledger WHERE user_id = p_user_id AND run_id = p_charge_id AND kind IN ('settle','refund')) THEN
    INSERT INTO public.credit_ledger (user_id, delta, reason, kind, run_id) VALUES (p_user_id, 0, 'Superagent chat completed', 'settle', p_charge_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.bw_refund_superagent_credits(p_user_id UUID, p_charge_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_amount INTEGER;
BEGIN
  SELECT delta INTO v_amount FROM public.credit_ledger WHERE user_id = p_user_id AND run_id = p_charge_id AND kind = 'reserve' LIMIT 1;
  IF NOT FOUND OR v_amount IS NULL OR v_amount >= 0 THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.credit_ledger WHERE user_id = p_user_id AND run_id = p_charge_id AND kind IN ('settle','refund')) THEN RETURN; END IF;
  UPDATE public.credits SET balance = balance - v_amount WHERE user_id = p_user_id;
  INSERT INTO public.credit_ledger (user_id, delta, reason, kind, run_id) VALUES (p_user_id, -v_amount, 'Refund — Superagent chat failed', 'refund', p_charge_id);
END $$;

CREATE TABLE IF NOT EXISTS public.rate_limit_hits (
  key TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (key, window_start)
);
GRANT ALL ON public.rate_limit_hits TO service_role;
REVOKE ALL ON public.rate_limit_hits FROM anon, authenticated;
ALTER TABLE public.rate_limit_hits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "rate limits are service role only" ON public.rate_limit_hits;
CREATE POLICY "rate limits are service role only" ON public.rate_limit_hits FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX IF NOT EXISTS rate_limit_hits_window_idx ON public.rate_limit_hits (window_start);

CREATE OR REPLACE FUNCTION public.bw_rate_limit_hit(p_key TEXT, p_window_ms BIGINT)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w TIMESTAMPTZ; c INTEGER;
BEGIN
  IF p_window_ms IS NULL OR p_window_ms < 1000 THEN p_window_ms := 60000; END IF;
  w := to_timestamp(floor(extract(epoch FROM now()) * 1000 / p_window_ms) * p_window_ms / 1000);
  INSERT INTO public.rate_limit_hits AS r (key, window_start, hits) VALUES (left(p_key,200), w, 1)
  ON CONFLICT (key, window_start) DO UPDATE SET hits = r.hits + 1, updated_at = now()
  RETURNING r.hits INTO c;
  RETURN c;
END $$;

CREATE OR REPLACE FUNCTION public.bw_rate_limit_sweep()
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE removed INTEGER;
BEGIN
  DELETE FROM public.rate_limit_hits WHERE window_start < now() - INTERVAL '1 day';
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END $$;

REVOKE ALL ON FUNCTION public.bw_reconcile_build_credits(UUID, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bw_reserve_credits(UUID, UUID, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bw_settle_credits(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bw_refund_credits(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bw_reserve_superagent_credits(UUID, UUID, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bw_settle_superagent_credits(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bw_refund_superagent_credits(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bw_rate_limit_hit(TEXT, BIGINT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bw_rate_limit_sweep() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_reconcile_build_credits(UUID, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.bw_reserve_credits(UUID, UUID, INTEGER, INTEGER, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.bw_settle_credits(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.bw_refund_credits(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.bw_reserve_superagent_credits(UUID, UUID, INTEGER, INTEGER, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.bw_settle_superagent_credits(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.bw_refund_superagent_credits(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.bw_rate_limit_hit(TEXT, BIGINT) TO service_role;
GRANT EXECUTE ON FUNCTION public.bw_rate_limit_sweep() TO service_role;
NOTIFY pgrst, 'reload schema';