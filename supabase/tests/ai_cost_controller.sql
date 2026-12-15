-- Run only against an isolated test database after applying migration.
BEGIN;
DO $$
DECLARE
  u uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  m date := date_trunc('month', now() AT TIME ZONE 'UTC')::date;
  n bigint;
BEGIN
  DELETE FROM public.bw_cost_budgets WHERE period=m AND scope='platform';
  IF public.bw_reserve_cost(a,u,'test','test',40) <> 'unconfigured' THEN RAISE EXCEPTION 'missing budget'; END IF;
  INSERT INTO public.bw_cost_budgets(scope,period,limit_micros)
    VALUES('platform',m,100),('user:'||u::text,m,80);
  IF public.bw_reserve_cost(a,u,'test','test',40) <> 'reserved' THEN RAISE EXCEPTION 'reserve'; END IF;
  IF public.bw_reserve_cost(a,u,'test','test',40) <> 'duplicate' THEN RAISE EXCEPTION 'duplicate'; END IF;
  IF public.bw_reserve_cost(b,u,'test','test',41) <> 'budget_exceeded' THEN RAISE EXCEPTION 'user limit'; END IF;
  IF public.bw_settle_cost(a,20) <> 'settled' THEN RAISE EXCEPTION 'settle'; END IF;
  IF public.bw_settle_cost(a,20) <> 'duplicate' THEN RAISE EXCEPTION 'duplicate settle'; END IF;
  IF public.bw_reserve_cost(b,u,'test','test',60) <> 'reserved' THEN RAISE EXCEPTION 'released capacity'; END IF;
  IF public.bw_settle_cost(b,81) <> 'settled' THEN RAISE EXCEPTION 'overrun'; END IF;
  IF public.bw_reserve_cost(c,u,'test','test',1) <> 'budget_exceeded' THEN RAISE EXCEPTION 'overrun must block'; END IF;
  SELECT spent_micros INTO n FROM public.bw_cost_budgets WHERE scope='platform' AND period=m;
  IF n <> 101 THEN RAISE EXCEPTION 'actual cost not recorded'; END IF;
  SELECT reserved_micros INTO n FROM public.bw_cost_budgets WHERE scope='platform' AND period=m;
  IF n <> 0 THEN RAISE EXCEPTION 'reservation leak'; END IF;
  IF has_function_privilege('authenticated','public.bw_reserve_cost(uuid,uuid,text,text,bigint)','EXECUTE') THEN
    RAISE EXCEPTION 'unsafe permission';
  END IF;
END $$;
ROLLBACK;
