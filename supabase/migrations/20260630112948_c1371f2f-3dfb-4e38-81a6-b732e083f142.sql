-- 1) credit_ledger: users must not insert their own ledger entries (server-side only)
DROP POLICY IF EXISTS "Users insert own ledger" ON public.credit_ledger;

-- 2) credits: users may only read their own balance, never mutate it
DROP POLICY IF EXISTS "Users manage own credits" ON public.credits;
CREATE POLICY "Users read own credits"
  ON public.credits
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 3) profiles: remove public exposure of plan/referral_code.
DROP POLICY IF EXISTS "Profiles are publicly readable" ON public.profiles;