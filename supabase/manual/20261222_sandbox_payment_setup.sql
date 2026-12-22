-- Owner-managed one-time sandbox prerequisites; must not overwrite existing payment functions.
-- Live settlement intentionally unavailable until signed checkout binding, cross-rail reservation and actual provider test complete.
-- This is NOT a live settlement migration. Do not run the old live scripts over it.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '45s';
CREATE TABLE IF NOT EXISTS public.paddle_subscriptions (
  id text PRIMARY KEY,
  user_id uuid NOT NULL,
  environment text NOT NULL CHECK (environment IN ('sandbox','live')),
  customer_id text NOT NULL,
  price_id text NOT NULL,
  plan text NOT NULL,
  status text NOT NULL,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  retained_plan text,
  retained_until timestamptz,
  provider_updated_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.paddle_subscriptions TO service_role;
REVOKE ALL ON public.paddle_subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.paddle_subscriptions TO authenticated;
ALTER TABLE public.paddle_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own card subscriptions" ON public.paddle_subscriptions
FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE INDEX IF NOT EXISTS paddle_subscriptions_user_env_idx ON public.paddle_subscriptions(user_id, environment, updated_at DESC);
CREATE TABLE IF NOT EXISTS public.paddle_payment_events (
  environment text NOT NULL,
  event_id text NOT NULL,
  object_id text NOT NULL,
  user_id uuid NOT NULL,
  target text NOT NULL,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (environment,event_id)
);
GRANT ALL ON public.paddle_payment_events TO service_role;
REVOKE ALL ON public.paddle_payment_events FROM PUBLIC, anon, authenticated;
ALTER TABLE public.paddle_payment_events ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX IF NOT EXISTS paddle_topup_once_idx ON public.paddle_payment_events(environment,object_id) WHERE kind = 'topup';
CREATE INDEX IF NOT EXISTS paddle_events_user_idx ON public.paddle_payment_events(user_id);
CREATE FUNCTION public.bw_apply_paddle_event(
  p_event_id text, p_environment text, p_user_id uuid, p_kind text,
  p_target text, p_object_id text, p_customer_id text, p_status text,
  p_period_end timestamptz, p_price_id text, p_cancel boolean, p_occurred_at timestamptz
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  old_row public.paddle_subscriptions%ROWTYPE;
  keep_plan text;
  keep_until timestamptz;
BEGIN
  IF p_environment IS DISTINCT FROM 'sandbox' THEN RAISE EXCEPTION 'live payment activation not verified'; END IF;
  IF p_user_id IS NULL OR p_event_id IS NULL OR p_object_id IS NULL OR p_occurred_at IS NULL OR p_kind IS NULL OR p_kind NOT IN ('subscription','topup') THEN RAISE EXCEPTION 'invalid payment'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_environment || ':' || p_object_id,0));
  INSERT INTO public.paddle_payment_events(environment,event_id,object_id,user_id,target,kind)
  VALUES(p_environment,p_event_id,p_object_id,p_user_id,p_target,p_kind)
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN 'already-applied'; END IF;
  IF p_kind = 'subscription' THEN
    IF p_target IS NULL OR p_status IS NULL OR p_target NOT IN ('pro','premium') OR p_status NOT IN ('active','trialing','past_due','paused','canceled') THEN RAISE EXCEPTION 'invalid subscription'; END IF;
    SELECT * INTO old_row FROM public.paddle_subscriptions WHERE id=p_object_id FOR UPDATE;
    IF FOUND AND (old_row.user_id <> p_user_id OR old_row.environment <> p_environment) THEN RAISE EXCEPTION 'identity mismatch'; END IF;
    IF old_row.provider_updated_at > p_occurred_at THEN RETURN 'stale'; END IF;
    keep_plan := old_row.retained_plan;
    keep_until := old_row.retained_until;
    IF keep_until IS NOT NULL AND (keep_until <= now() OR p_period_end > keep_until) THEN keep_plan := NULL; keep_until := NULL; END IF;
    IF old_row.plan='premium' AND p_target='pro' AND old_row.current_period_end > now()
       AND p_period_end = old_row.current_period_end THEN
      keep_plan := 'premium'; keep_until := old_row.current_period_end;
    END IF;
    IF p_target='premium' THEN keep_plan := NULL; keep_until := NULL; END IF;
    INSERT INTO public.paddle_subscriptions(id,user_id,environment,customer_id,price_id,plan,status,current_period_end,cancel_at_period_end,retained_plan,retained_until,provider_updated_at)
    VALUES(p_object_id,p_user_id,p_environment,p_customer_id,p_price_id,p_target,p_status,p_period_end,p_cancel,keep_plan,keep_until,p_occurred_at)
    ON CONFLICT(id) DO UPDATE SET price_id=EXCLUDED.price_id,plan=EXCLUDED.plan,status=EXCLUDED.status,
      current_period_end=EXCLUDED.current_period_end,cancel_at_period_end=EXCLUDED.cancel_at_period_end,
      retained_plan=EXCLUDED.retained_plan,retained_until=EXCLUDED.retained_until,
      provider_updated_at=EXCLUDED.provider_updated_at,updated_at=now();
  ELSE
    IF p_target IS NULL OR p_target NOT IN ('credit_pack','fable_2','fable_5','fable_10') OR p_status IS DISTINCT FROM 'completed' THEN RAISE EXCEPTION 'invalid topup'; END IF;
  END IF;
  RETURN 'applied';
END $$;
REVOKE ALL ON FUNCTION public.bw_apply_paddle_event(text,text,uuid,text,text,text,text,text,timestamptz,text,boolean,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bw_apply_paddle_event(text,text,uuid,text,text,text,text,text,timestamptz,text,boolean,timestamptz) TO service_role;
NOTIFY pgrst, 'reload schema';
ALTER TABLE public.credit_ledger ADD COLUMN IF NOT EXISTS payment_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS credit_ledger_payment_id_uidx
  ON public.credit_ledger (payment_id)
  WHERE payment_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS public.payment_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  provider TEXT NOT NULL DEFAULT 'razorpay',
  event TEXT NOT NULL,
  payment_id TEXT,
  order_id TEXT,
  user_id UUID,
  target TEXT,
  amount_paise INTEGER,
  outcome TEXT NOT NULL,
  error TEXT
);
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "payment events are service role only" ON public.payment_events
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);
REVOKE ALL ON TABLE public.payment_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.payment_events TO service_role;
CREATE INDEX IF NOT EXISTS payment_events_payment_idx
  ON public.payment_events (payment_id);
CREATE INDEX IF NOT EXISTS payment_events_created_idx
  ON public.payment_events (created_at);
CREATE TABLE IF NOT EXISTS public.payment_reconciliation (
  payment_id TEXT NOT NULL PRIMARY KEY,
  user_id UUID NOT NULL,
  target TEXT NOT NULL,
  amount_paise INTEGER,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);
ALTER TABLE public.payment_reconciliation ENABLE ROW LEVEL SECURITY;
CREATE POLICY "payment reconciliation is service role only" ON public.payment_reconciliation
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);
REVOKE ALL ON TABLE public.payment_reconciliation FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.payment_reconciliation TO service_role;
CREATE INDEX IF NOT EXISTS payment_reconciliation_status_idx
  ON public.payment_reconciliation (status);
CREATE TABLE IF NOT EXISTS public.payment_refunds (
  payment_id TEXT NOT NULL PRIMARY KEY,
  user_id UUID NOT NULL,
  target TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "payment refunds are service role only" ON public.payment_refunds
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);
REVOKE ALL ON TABLE public.payment_refunds FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.payment_refunds TO service_role;
CREATE FUNCTION public.bw_fulfil_razorpay_payment(
  p_user_id UUID,
  p_target TEXT,
  p_payment_id TEXT,
  p_amount_paise INTEGER,
  p_credits INTEGER,
  p_kind TEXT,
  p_fable_microcents BIGINT,
  p_months INTEGER,
  p_reason TEXT
) RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Razorpay settlement disabled until isolated live-readiness verification';
END
$$;
REVOKE ALL ON FUNCTION public.bw_fulfil_razorpay_payment(UUID, TEXT, TEXT, INTEGER, INTEGER, TEXT, BIGINT, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_fulfil_razorpay_payment(UUID, TEXT, TEXT, INTEGER, INTEGER, TEXT, BIGINT, INTEGER, TEXT) TO service_role;
CREATE FUNCTION public.bw_revoke_razorpay_payment(
  p_user_id UUID,
  p_target TEXT,
  p_payment_id TEXT,
  p_credits INTEGER,
  p_kind TEXT,
  p_fable_microcents BIGINT
) RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Razorpay settlement disabled until isolated live-readiness verification';
END
$$;
REVOKE ALL ON FUNCTION public.bw_revoke_razorpay_payment(UUID, TEXT, TEXT, INTEGER, TEXT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_revoke_razorpay_payment(UUID, TEXT, TEXT, INTEGER, TEXT, BIGINT) TO service_role;
CREATE FUNCTION public.bw_sweep_expired_subscriptions()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN 0;
END
$$;
REVOKE ALL ON FUNCTION public.bw_sweep_expired_subscriptions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_sweep_expired_subscriptions() TO service_role;
CREATE FUNCTION public.bw_payment_readiness() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('paddle_schema', to_regclass('public.paddle_subscriptions') IS NOT NULL AND to_regclass('public.paddle_payment_events') IS NOT NULL AND to_regprocedure('public.bw_apply_paddle_event(text,text,uuid,text,text,text,text,text,timestamptz,text,boolean,timestamptz)') IS NOT NULL,
  'razorpay_schema', to_regclass('public.payment_events') IS NOT NULL AND to_regclass('public.payment_reconciliation') IS NOT NULL AND to_regclass('public.payment_refunds') IS NOT NULL AND to_regprocedure('public.bw_fulfil_razorpay_payment(uuid,text,text,integer,integer,text,bigint,integer,text)') IS NOT NULL,
  'live_ready',false,'paddle_sandbox_ready',true,'razorpay_sandbox_ready',false)
$$;
REVOKE ALL ON FUNCTION public.bw_payment_readiness() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_payment_readiness() TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;

