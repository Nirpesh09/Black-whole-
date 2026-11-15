-- Pre-launch audit fix round (Step 3), access-control cluster.
-- File: supabase/migrations/20261115000002_profile_plan_freeze.sql
--
-- APPLY BY HAND in Lovable Cloud -> SQL editor (repo migrations are not
-- auto-applied — same convention as 20261115000000_shared_rate_limit.sql),
-- and apply it BEFORE publishing the staged code: the Fable RPCs below
-- are called by the new fable-limit.server.ts, and isFableAllowed fails
-- CLOSED when bw_fable_allowed is missing (all Fable denied until this
-- lands). The email-code salt column must also exist before the new
-- issueEmailVerificationCode runs, or its insert fails.
--
-- Contents:
--   1. 3.2 Critical — freeze profiles.plan for non-service roles: column
--       revoke for `authenticated` (+ `anon`) AND the
--       protect_profile_staff_fields trigger extended to plan.
--   2. 3.4 — atomic Fable metering RPCs (bw_fable_record_usage,
--       bw_fable_add_purchased, bw_fable_allowed).
--   3. 2.3 — per-code salt column on email_verifications.
--   4. 3.4 — Superagent settle/refund race: per-charge advisory lock so
--       a settle racing a refund can no longer double-apply. (No new
--       unique constraint on credit_ledger here — that constraint is
--       owned by the payments agent; the lock is the fix that fits
--       inside this migration.)
--
-- Idempotent: safe to re-run.

-- ── 1. profiles.plan freeze ──────────────────────────────────────────
-- The browser client is a full Supabase client, so any signed-in user
-- could previously run `update profiles set plan = 'ultra'` from
-- devtools and collect 1000 credits/month + Fable (audit 3.2). Belt
-- and braces: the column revoke stops the UPDATE at the grant layer,
-- and the trigger freezes the value even if a grant ever regresses.
-- Server code (service_role) is unaffected by both, so admin grants
-- (setUserPlan / ownerSetUserPlan) keep working — but server code no
-- longer READS profiles.plan either (resolveUserPlan now derives the
-- plan from subscriptions only).
REVOKE UPDATE (plan, is_owner, staff_tier) ON public.profiles FROM authenticated;
REVOKE UPDATE (plan, is_owner, staff_tier) ON public.profiles FROM anon;

-- Extend the existing trigger (drizzle 0021 is the latest definition;
-- this supersedes it live — keep drizzle 0021 in sync on the next
-- drizzle pass so a regeneration does not clobber the plan freeze).
create or replace function public.protect_profile_staff_fields()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.is_owner := false;
      new.staff_tier := null;
      new.plan := 'free';
    else
      new.is_owner := old.is_owner;
      new.staff_tier := old.staff_tier;
      new.plan := old.plan;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_staff_fields on public.profiles;
create trigger protect_profile_staff_fields
  before insert or update on public.profiles
  for each row execute function public.protect_profile_staff_fields();

-- ── 2. Atomic Fable metering ─────────────────────────────────────────
-- The old recordFableUsage was read-modify-write (plus a separate
-- purchased-drawdown update) and isFableAllowed read spend and limit in
-- two queries, so concurrent sends could lose charges and jointly
-- overshoot the $2/user/month cap. All three RPCs below are single
-- statements. Money unit: micro-dollars (1/1,000,000 USD); the base
-- allowance is $2 = 2,000,000 micro-dollars.
--
-- bw_fable_record_usage: adds p_microcents to this month's spend,
-- capped at the effective allowance (base + purchased balance) IN THE
-- SAME statement, and draws the purchased balance down for the part
-- above the base. A send that pushes past the cap is recorded AT the
-- cap; the next gate check then denies further Fable. Returns the new
-- recorded spend. The credits row is created on first use (ON
-- CONFLICT on the credits_user_id_key unique index).
CREATE OR REPLACE FUNCTION public.bw_fable_record_usage(
  p_user_id uuid,
  p_microcents bigint,
  p_period text
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_new bigint;
BEGIN
  IF p_microcents IS NULL OR p_microcents <= 0 THEN RETURN 0; END IF;
  IF p_period IS NULL OR p_period = '' THEN
    p_period := to_char(now(), 'YYYY-MM');
  END IF;
  INSERT INTO public.credits (user_id, fable_usd_microcents, fable_period, fable_purchased_usd_microcents)
  VALUES (p_user_id, LEAST(p_microcents, 2000000), p_period, 0)
  ON CONFLICT (user_id) DO UPDATE SET
    fable_usd_microcents = LEAST(
      2000000 + credits.fable_purchased_usd_microcents,
      (CASE WHEN credits.fable_period = EXCLUDED.fable_period THEN credits.fable_usd_microcents ELSE 0 END)
        + EXCLUDED.fable_usd_microcents
    ),
    fable_period = EXCLUDED.fable_period,
    fable_purchased_usd_microcents = GREATEST(0, credits.fable_purchased_usd_microcents - (
      GREATEST(0,
        LEAST(
          2000000 + credits.fable_purchased_usd_microcents,
          (CASE WHEN credits.fable_period = EXCLUDED.fable_period THEN credits.fable_usd_microcents ELSE 0 END)
            + EXCLUDED.fable_usd_microcents
        ) - 2000000)
      - GREATEST(0,
        (CASE WHEN credits.fable_period = EXCLUDED.fable_period THEN credits.fable_usd_microcents ELSE 0 END)
          - 2000000)
    ))
  RETURNING fable_usd_microcents INTO v_new;
  RETURN v_new;
END $$;

-- bw_fable_add_purchased: atomically adds purchased Fable credit (paid
-- pack fulfilment). The old code was read-modify-write and could lose a
-- grant when two fulfilments raced. Returns the new purchased balance.
CREATE OR REPLACE FUNCTION public.bw_fable_add_purchased(
  p_user_id uuid,
  p_microcents bigint
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_new bigint;
BEGIN
  IF p_microcents IS NULL OR p_microcents <= 0 THEN RETURN 0; END IF;
  INSERT INTO public.credits (user_id, fable_usd_microcents, fable_period, fable_purchased_usd_microcents)
  VALUES (p_user_id, 0, NULL, p_microcents)
  ON CONFLICT (user_id) DO UPDATE SET
    fable_purchased_usd_microcents =
      credits.fable_purchased_usd_microcents + EXCLUDED.fable_purchased_usd_microcents
  RETURNING fable_purchased_usd_microcents INTO v_new;
  RETURN v_new;
END $$;

-- bw_fable_allowed: one SELECT compares this month's spend against the
-- effective allowance (base $2 + purchased balance). p_period is
-- passed in (YYYY-MM, server month) so the gate and the recorder agree
-- on the month. No row yet means no spend — allowed.
CREATE OR REPLACE FUNCTION public.bw_fable_allowed(
  p_user_id uuid,
  p_period text
) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((
    SELECT
      CASE WHEN fable_period = p_period THEN fable_usd_microcents ELSE 0 END
        < 2000000 + fable_purchased_usd_microcents
    FROM public.credits
    WHERE user_id = p_user_id
  ), TRUE);
$$;

REVOKE ALL ON FUNCTION public.bw_fable_record_usage(UUID, BIGINT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_fable_record_usage(UUID, BIGINT, TEXT) TO service_role;
REVOKE ALL ON FUNCTION public.bw_fable_add_purchased(UUID, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_fable_add_purchased(UUID, BIGINT) TO service_role;
REVOKE ALL ON FUNCTION public.bw_fable_allowed(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bw_fable_allowed(UUID, TEXT) TO service_role;

-- ── 3. Email verification code salt ──────────────────────────────────
-- The old code stored an unsalted SHA-256 of a 6-digit code — 1M
-- possibilities, trivially brute-forceable offline if the table ever
-- leaked (audit 2.3). New codes store SHA-256(salt || ':' || code)
-- with a fresh 128-bit salt per code. Rows issued before this
-- migration have NULL salt and verify against the legacy unsalted hash;
-- they expire within 15 minutes of deploy.
alter table public.email_verifications
  add column if not exists code_salt text;

-- ── 4. Superagent settle/refund race ─────────────────────────────────
-- bw_settle_superagent_credits / bw_refund_superagent_credits
-- (20261114000000) are idempotent by existence checks, but the check
-- and the insert were not atomic: a settle racing a refund for the same
-- charge could both pass the check and double-apply. There is no
-- UNIQUE (run_id, kind) on credit_ledger to lean on (that constraint
-- is the payments agent's), so both functions now take a transaction
-- advisory lock keyed by charge id first, serializing settle/refund
-- for one charge. Bodies are otherwise verbatim from 20261114000000.
CREATE OR REPLACE FUNCTION public.bw_settle_superagent_credits(
  p_user_id UUID,
  p_charge_id UUID
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.role() = 'authenticated' AND auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  PERFORM pg_advisory_xact_lock(727271, hashtext(p_charge_id::text));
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
  PERFORM pg_advisory_xact_lock(727271, hashtext(p_charge_id::text));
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

GRANT EXECUTE ON FUNCTION public.bw_settle_superagent_credits(UUID, UUID)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bw_refund_superagent_credits(UUID, UUID)
  TO authenticated, service_role;
