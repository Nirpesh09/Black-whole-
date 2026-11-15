-- Razorpay atomic fulfilment (pre-launch audit 5.6, 6.6, 7.2, 7.3, 7.5, 10.5).
--
-- The old fulfilment was check-then-insert for its idempotency marker plus
-- select-then-write for the balance, so a concurrent verify + webhook
-- delivery could double-grant, and a grant that failed after the marker
-- was written could never be retried ("already-fulfilled" with no grant).
-- This migration makes fulfilment one transaction:
--   * credit_ledger.payment_id + partial unique index — the marker is the
--     grant's atomicity guard; a concurrent duplicate gets
--     "already-fulfilled" from inside the RPC, never a second grant.
--   * bw_fulfil_razorpay_payment — marker + grant (plan / normal credits /
--     Fable purchased credit, each a single atomic increment) in one
--     transaction. Any failure rolls the marker back too, so the payment
--     lands in payment_reconciliation for retry instead of being stuck.
--   * bw_revoke_razorpay_payment + payment_refunds — a refunded payment
--     loses what it bought, once ever (one revoke per payment id).
--   * bw_sweep_expired_subscriptions — downgrades subscriptions past
--     current_period_end to free (purchases are one-time, 1-month, no
--     auto-renewal, so nothing ever renews them).
--   * payment_events — every webhook event / verify outcome, for disputes.
--   * payment_reconciliation — failed grants queued for retry.
--
-- Depends on: credit_ledger (run_id, kind columns from
-- 20261021200000_build_credits.sql) and credits.fable_purchased_usd_microcents
-- (20261111000001_fable_purchased.sql — only the Fable branch touches it).
--
-- Apply by hand in Lovable Cloud -> SQL editor (repo migrations are not
-- auto-applied), then publish. Until it exists, fulfilment fails closed
-- and queues to payment_reconciliation — run
-- retryFailedRazorpayFulfilments() after applying.

-- One payment id, one fulfilment marker, ever.
ALTER TABLE public.credit_ledger ADD COLUMN IF NOT EXISTS payment_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS credit_ledger_payment_id_uidx
  ON public.credit_ledger (payment_id)
  WHERE payment_id IS NOT NULL;

-- Every Razorpay webhook event / verify outcome (audit 10.5). No secrets,
-- no signature values, no card/bank details — only ids, target, amount,
-- outcome. Service role only.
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

DROP POLICY IF EXISTS "payment events are service role only" ON public.payment_events;
CREATE POLICY "payment events are service role only" ON public.payment_events
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON TABLE public.payment_events FROM anon, authenticated;

CREATE INDEX IF NOT EXISTS payment_events_payment_idx
  ON public.payment_events (payment_id);
CREATE INDEX IF NOT EXISTS payment_events_created_idx
  ON public.payment_events (created_at);

-- Failed grants queued for retry (audit 5.6). One row per payment id.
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

DROP POLICY IF EXISTS "payment reconciliation is service role only" ON public.payment_reconciliation;
CREATE POLICY "payment reconciliation is service role only" ON public.payment_reconciliation
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON TABLE public.payment_reconciliation FROM anon, authenticated;

CREATE INDEX IF NOT EXISTS payment_reconciliation_status_idx
  ON public.payment_reconciliation (status);

-- One revoke per refunded payment, ever (audit 7.3).
CREATE TABLE IF NOT EXISTS public.payment_refunds (
  payment_id TEXT NOT NULL PRIMARY KEY,
  user_id UUID NOT NULL,
  target TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payment refunds are service role only" ON public.payment_refunds;
CREATE POLICY "payment refunds are service role only" ON public.payment_refunds
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON TABLE public.payment_refunds FROM anon, authenticated;

-- Atomic fulfilment: idempotency marker + grant in one transaction.
-- Returns 'granted' or 'already-fulfilled'. Raises on any grant failure,
-- which rolls the marker back too — the caller queues the payment for
-- retry instead of leaving a marker with no grant behind.
CREATE OR REPLACE FUNCTION public.bw_fulfil_razorpay_payment(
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
SET search_path = public
AS $$
DECLARE
  v_until TIMESTAMPTZ;
BEGIN
  IF auth.role() = 'authenticated' AND auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF p_amount_paise IS NULL OR p_amount_paise <= 0 THEN
    RAISE EXCEPTION 'invalid amount';
  END IF;

  -- Atomic idempotency marker: the partial unique index on
  -- credit_ledger.payment_id makes the second concurrent insert fail.
  BEGIN
    INSERT INTO public.credit_ledger (user_id, delta, reason, kind, payment_id)
    VALUES (p_user_id, 0, p_reason, 'razorpay', p_payment_id);
  EXCEPTION WHEN unique_violation THEN
    RETURN 'already-fulfilled';
  END;

  IF p_kind = 'normal' THEN
    -- Single atomic increment — never select-then-write (audit 7.5).
    INSERT INTO public.credits (user_id, balance)
    VALUES (p_user_id, p_credits)
    ON CONFLICT (user_id) DO UPDATE
      SET balance = COALESCE(public.credits.balance, 0) + EXCLUDED.balance;
    INSERT INTO public.credit_ledger (user_id, delta, reason, kind)
    VALUES (p_user_id, p_credits, 'Top-up purchase (Razorpay ' || right(p_payment_id, 8) || ')', 'grant');
  ELSIF p_kind = 'fable' THEN
    -- Single atomic increment of the purchased Fable balance (audit 7.5):
    -- the old select-prior-then-update in fable-limit.server.ts raced.
    INSERT INTO public.credits (user_id, balance, fable_purchased_usd_microcents)
    VALUES (p_user_id, 0, p_fable_microcents)
    ON CONFLICT (user_id) DO UPDATE
      SET fable_purchased_usd_microcents =
        COALESCE(public.credits.fable_purchased_usd_microcents, 0) + EXCLUDED.fable_purchased_usd_microcents;
    INSERT INTO public.credit_ledger (user_id, delta, reason, kind)
    VALUES (p_user_id, 0, 'Fable credit purchase (Razorpay ' || right(p_payment_id, 8) || ')', 'grant');
  ELSIF p_kind = 'plan' THEN
    v_until := now() + make_interval(months => p_months);
    INSERT INTO public.subscriptions (user_id, plan, status, current_period_end)
    VALUES (p_user_id, p_target, 'active', v_until)
    ON CONFLICT (user_id) DO UPDATE
      SET plan = EXCLUDED.plan,
          status = 'active',
          current_period_end = EXCLUDED.current_period_end;
    UPDATE public.profiles SET plan = p_target WHERE id = p_user_id;
  ELSE
    RAISE EXCEPTION 'unknown fulfilment kind %', p_kind;
  END IF;

  RETURN 'granted';
END
$$;

REVOKE ALL ON FUNCTION public.bw_fulfil_razorpay_payment(UUID, TEXT, TEXT, INTEGER, INTEGER, TEXT, BIGINT, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_fulfil_razorpay_payment(UUID, TEXT, TEXT, INTEGER, INTEGER, TEXT, BIGINT, INTEGER, TEXT) TO service_role;

-- Refund revocation: one revoke per payment, ever. Clamps granted credits
-- back toward zero, never below it (audit 7.3). Returns 'revoked' or
-- 'already-revoked'.
CREATE OR REPLACE FUNCTION public.bw_revoke_razorpay_payment(
  p_user_id UUID,
  p_target TEXT,
  p_payment_id TEXT,
  p_credits INTEGER,
  p_kind TEXT,
  p_fable_microcents BIGINT
) RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'authenticated' AND auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  INSERT INTO public.payment_refunds (payment_id, user_id, target)
  VALUES (p_payment_id, p_user_id, p_target)
  ON CONFLICT (payment_id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN 'already-revoked';
  END IF;

  IF p_kind = 'plan' THEN
    UPDATE public.subscriptions SET status = 'refunded'
    WHERE user_id = p_user_id AND plan = p_target AND status = 'active';
    UPDATE public.profiles SET plan = 'free' WHERE id = p_user_id AND plan = p_target;
    UPDATE public.credits
    SET balance = GREATEST(0, COALESCE(balance, 0) - p_credits)
    WHERE user_id = p_user_id;
  ELSIF p_kind = 'normal' THEN
    UPDATE public.credits
    SET balance = GREATEST(0, COALESCE(balance, 0) - p_credits)
    WHERE user_id = p_user_id;
  ELSIF p_kind = 'fable' THEN
    UPDATE public.credits
    SET fable_purchased_usd_microcents =
      GREATEST(0, COALESCE(fable_purchased_usd_microcents, 0) - p_fable_microcents)
    WHERE user_id = p_user_id;
  END IF;

  -- No payment_id on the revoke ledger row: the fulfil marker already
  -- owns that payment id under the unique index.
  INSERT INTO public.credit_ledger (user_id, delta, reason, kind)
  VALUES (
    p_user_id,
    CASE WHEN p_kind = 'normal' THEN -p_credits ELSE 0 END,
    'Refund — Razorpay ' || right(p_payment_id, 8) || ' revoked ' || p_target,
    'refund'
  );

  RETURN 'revoked';
END
$$;

REVOKE ALL ON FUNCTION public.bw_revoke_razorpay_payment(UUID, TEXT, TEXT, INTEGER, TEXT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_revoke_razorpay_payment(UUID, TEXT, TEXT, INTEGER, TEXT, BIGINT) TO service_role;

-- Expiry sweeper: downgrade subscriptions past current_period_end to free.
-- Purchases are one-time 1-month grants with no auto-renewal, so nothing
-- ever renews them — run this from a cron (audit 7.3). Returns how many
-- subscriptions were swept.
CREATE OR REPLACE FUNCTION public.bw_sweep_expired_subscriptions()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
  v_count INTEGER := 0;
BEGIN
  FOR r IN
    SELECT user_id, plan FROM public.subscriptions
    WHERE status = 'active'
      AND current_period_end IS NOT NULL
      AND current_period_end < now()
      AND plan IN ('pro', 'premium')
  LOOP
    UPDATE public.subscriptions SET status = 'expired'
    WHERE user_id = r.user_id AND status = 'active';
    UPDATE public.profiles SET plan = 'free'
    WHERE id = r.user_id AND plan = r.plan;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END
$$;

REVOKE ALL ON FUNCTION public.bw_sweep_expired_subscriptions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_sweep_expired_subscriptions() TO service_role;
