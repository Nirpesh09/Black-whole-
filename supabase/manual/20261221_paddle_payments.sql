-- SUPERSEDED: DO NOT APPLY. New live purchases are not verified.
-- Use 20261222_sandbox_payment_setup.sql for owner-only tests, not live settlement.
-- Run in the SQL editor of YOUR Supabase project, not the old Lovable Cloud.
-- Additive. Test purchases never change live plans or balances.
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
GRANT SELECT ON public.paddle_subscriptions TO authenticated;
GRANT ALL ON public.paddle_subscriptions TO service_role;
REVOKE ALL ON public.paddle_subscriptions FROM anon;
ALTER TABLE public.paddle_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Read own card subscriptions" ON public.paddle_subscriptions;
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
REVOKE ALL ON public.paddle_payment_events FROM anon, authenticated;
ALTER TABLE public.paddle_payment_events ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX IF NOT EXISTS paddle_topup_once_idx ON public.paddle_payment_events(environment,object_id) WHERE kind = 'topup';
CREATE INDEX IF NOT EXISTS paddle_events_user_idx ON public.paddle_payment_events(user_id);

CREATE OR REPLACE FUNCTION public.bw_apply_paddle_event(
  p_event_id text, p_environment text, p_user_id uuid, p_kind text,
  p_target text, p_object_id text, p_customer_id text, p_status text,
  p_period_end timestamptz, p_price_id text, p_cancel boolean, p_occurred_at timestamptz
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  old_row public.paddle_subscriptions%ROWTYPE;
  keep_plan text;
  keep_until timestamptz;
  effective_plan text;
  topup integer;
BEGIN
  IF p_environment NOT IN ('sandbox','live') OR p_kind NOT IN ('subscription','topup') THEN RAISE EXCEPTION 'invalid payment'; END IF;
  -- Serializes a user's events and grants without cross-request process state.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text || p_environment,0));
  INSERT INTO public.paddle_payment_events(environment,event_id,object_id,user_id,target,kind)
  VALUES(p_environment,p_event_id,p_object_id,p_user_id,p_target,p_kind)
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN 'already-applied'; END IF;
  IF p_kind = 'subscription' THEN
    IF p_target NOT IN ('pro','premium') OR p_status NOT IN ('active','trialing','past_due','paused','canceled') THEN RAISE EXCEPTION 'invalid subscription'; END IF;
    SELECT * INTO old_row FROM public.paddle_subscriptions WHERE id=p_object_id FOR UPDATE;
    IF FOUND AND (old_row.user_id <> p_user_id OR old_row.environment <> p_environment) THEN RAISE EXCEPTION 'identity mismatch'; END IF;
    IF old_row.provider_updated_at > p_occurred_at THEN RETURN 'stale'; END IF;
    keep_plan := old_row.retained_plan;
    keep_until := old_row.retained_until;
    IF keep_until IS NOT NULL AND (keep_until <= now() OR p_period_end > keep_until) THEN keep_plan := NULL; keep_until := NULL; END IF;
    -- A downgrade changes the next invoice without taking away the paid tier.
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
    IF p_environment='live' THEN
      effective_plan := CASE WHEN p_status IN ('active','trialing','past_due','canceled') AND p_period_end > now()
        THEN COALESCE(keep_plan,p_target) ELSE 'free' END;
      -- Existing server-side gates read this trusted, one-row billing snapshot.
      INSERT INTO public.subscriptions(user_id,plan,status,current_period_end)
      VALUES(p_user_id,effective_plan,CASE WHEN effective_plan='free' THEN 'expired' ELSE 'active' END,p_period_end)
      ON CONFLICT(user_id) DO UPDATE SET plan=EXCLUDED.plan,status=EXCLUDED.status,current_period_end=EXCLUDED.current_period_end,updated_at=now();
    END IF;
  ELSE
    IF p_target NOT IN ('credit_pack','fable_2','fable_5','fable_10') OR p_status <> 'completed' THEN RAISE EXCEPTION 'invalid topup'; END IF;
    IF p_environment='live' THEN
      IF p_target='credit_pack' THEN
        INSERT INTO public.credits(user_id,balance) VALUES(p_user_id,300)
        ON CONFLICT(user_id) DO UPDATE SET balance=COALESCE(public.credits.balance,0)+300;
        INSERT INTO public.credit_ledger(user_id,delta,reason,kind) VALUES(p_user_id,300,'Card top-up '||p_object_id,'grant');
      ELSE
        topup := CASE p_target WHEN 'fable_2' THEN 2 WHEN 'fable_5' THEN 5 ELSE 10 END;
        INSERT INTO public.credits(user_id,balance,fable_purchased_usd_microcents) VALUES(p_user_id,0,topup*1000000)
        ON CONFLICT(user_id) DO UPDATE SET fable_purchased_usd_microcents=COALESCE(public.credits.fable_purchased_usd_microcents,0)+topup*1000000;
        INSERT INTO public.credit_ledger(user_id,delta,reason,kind) VALUES(p_user_id,0,'Fable card top-up '||p_object_id,'grant');
      END IF;
    END IF;
  END IF;
  RETURN 'applied';
END $$;
REVOKE ALL ON FUNCTION public.bw_apply_paddle_event(text,text,uuid,text,text,text,text,text,timestamptz,text,boolean,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bw_apply_paddle_event(text,text,uuid,text,text,text,text,text,timestamptz,text,boolean,timestamptz) TO service_role;
NOTIFY pgrst, 'reload schema';
