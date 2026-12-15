-- Monetary budget guard, independent of customer credit billing.
-- All amounts are integer USD microdollars (1 USD = 1,000,000).
-- No budgets are seeded: enable only after verified pricing and integration.
CREATE TABLE public.bw_cost_budgets (
  scope text NOT NULL CHECK (scope = 'platform' OR scope ~ '^user:[0-9a-f-]{36}$'),
  period date NOT NULL CHECK (extract(day from period) = 1),
  limit_micros bigint NOT NULL CHECK (limit_micros BETWEEN 0 AND 9007199254740991),
  reserved_micros bigint NOT NULL DEFAULT 0 CHECK (reserved_micros >= 0),
  spent_micros bigint NOT NULL DEFAULT 0 CHECK (spent_micros >= 0),
  PRIMARY KEY (scope, period)
);

CREATE TABLE public.bw_cost_operations (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  period date NOT NULL,
  provider text NOT NULL CHECK (length(provider) BETWEEN 1 AND 100),
  model text NOT NULL CHECK (length(model) BETWEEN 1 AND 200),
  estimate_micros bigint NOT NULL CHECK (estimate_micros BETWEEN 1 AND 9007199254740991),
  actual_micros bigint CHECK (actual_micros BETWEEN 0 AND 9007199254740991),
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  CHECK ((actual_micros IS NULL) = (settled_at IS NULL))
);
CREATE INDEX bw_cost_operations_user_period_idx ON public.bw_cost_operations(user_id, period);
ALTER TABLE public.bw_cost_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bw_cost_operations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bw_cost_budgets, public.bw_cost_operations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.bw_cost_budgets TO service_role;
GRANT SELECT ON public.bw_cost_operations TO service_role;

-- Call once immediately before any platform-funded provider attempt.
-- Duplicate IDs cannot authorize another outbound attempt.
CREATE FUNCTION public.bw_reserve_cost(p_id uuid, p_user_id uuid, p_provider text,
  p_model text, p_estimate_micros bigint)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_period date := date_trunc('month', now() AT TIME ZONE 'UTC')::date;
  v_user text := 'user:' || p_user_id::text;
  v_global public.bw_cost_budgets%ROWTYPE;
  v_account public.bw_cost_budgets%ROWTYPE;
BEGIN
  IF p_id IS NULL OR p_user_id IS NULL OR p_provider IS NULL OR p_model IS NULL
    OR p_estimate_micros IS NULL OR p_estimate_micros NOT BETWEEN 1 AND 9007199254740991
  THEN RAISE EXCEPTION 'invalid cost reservation'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_id::text, 0));
  IF EXISTS (SELECT 1 FROM public.bw_cost_operations WHERE id=p_id) THEN
    RETURN 'duplicate';
  END IF;
  SELECT * INTO v_global FROM public.bw_cost_budgets WHERE scope='platform' AND period=v_period FOR UPDATE;
  IF NOT FOUND THEN RETURN 'unconfigured'; END IF;
  SELECT * INTO v_account FROM public.bw_cost_budgets WHERE scope=v_user AND period=v_period FOR UPDATE;
  IF NOT FOUND THEN RETURN 'unconfigured'; END IF;
  IF v_global.spent_micros::numeric + v_global.reserved_micros + p_estimate_micros > v_global.limit_micros
    OR v_account.spent_micros::numeric + v_account.reserved_micros + p_estimate_micros > v_account.limit_micros
  THEN RETURN 'budget_exceeded'; END IF;
  INSERT INTO public.bw_cost_operations(id,user_id,period,provider,model,estimate_micros)
    VALUES(p_id,p_user_id,v_period,p_provider,p_model,p_estimate_micros);
  UPDATE public.bw_cost_budgets SET reserved_micros=reserved_micros+p_estimate_micros
    WHERE period=v_period AND scope IN ('platform',v_user);
  RETURN 'reserved';
END $$;

-- Only settle with verified billed cost (zero only for confirmed no charge).
-- Unknown outcomes retain their reservations for later reconciliation.
-- Record overruns in full rather than hiding them; future reservations stop
-- when the budget is exhausted. Late settlements stay in the original period.
CREATE FUNCTION public.bw_settle_cost(p_id uuid, p_actual_micros bigint)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_op public.bw_cost_operations%ROWTYPE;
  v_user text;
BEGIN
  IF p_id IS NULL OR p_actual_micros IS NULL OR p_actual_micros NOT BETWEEN 0 AND 9007199254740991
  THEN RAISE EXCEPTION 'invalid cost settlement'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_id::text, 0));
  SELECT * INTO v_op FROM public.bw_cost_operations WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v_op.settled_at IS NOT NULL THEN
    IF v_op.actual_micros = p_actual_micros THEN RETURN 'duplicate'; END IF;
    RAISE EXCEPTION 'conflicting cost settlement';
  END IF;
  v_user := 'user:' || v_op.user_id::text;
  PERFORM 1 FROM public.bw_cost_budgets WHERE period=v_op.period AND scope='platform' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'platform budget missing'; END IF;
  PERFORM 1 FROM public.bw_cost_budgets WHERE period=v_op.period AND scope=v_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'user budget missing'; END IF;
  UPDATE public.bw_cost_budgets
    SET reserved_micros=reserved_micros-v_op.estimate_micros,
        spent_micros=spent_micros+p_actual_micros
    WHERE period=v_op.period AND scope IN ('platform',v_user);
  UPDATE public.bw_cost_operations SET actual_micros=p_actual_micros, settled_at=now() WHERE id=p_id;
  RETURN 'settled';
END $$;

REVOKE ALL ON FUNCTION public.bw_reserve_cost(uuid,uuid,text,text,bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bw_settle_cost(uuid,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_reserve_cost(uuid,uuid,text,text,bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.bw_settle_cost(uuid,bigint) TO service_role;
