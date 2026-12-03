-- 0026: freeze profiles.plan for non-service roles (drizzle mirror).
--
-- This is the drizzle mirror of supabase/migrations/
-- 20261115000002_profile_plan_freeze.sql §1. The triage doc claimed a
-- 0026 mirror existed; it did not, so it is created here. Apply either
-- pipeline — both files are idempotent and safe to run twice.
--
-- Before: any signed-in user could run `update profiles set plan =
-- 'pro'` from devtools and collect paid features, because the plan
-- column was writable and server code read it (audit 3.2). Belt and
-- braces: the column revoke stops the UPDATE at the grant layer, and
-- the trigger freezes the value even if a grant ever regresses.
-- Server code (service_role) is unaffected by both, so admin grants
-- (setUserPlan / ownerSetUserPlan) keep working — and server code no
-- longer reads profiles.plan for gating anyway (resolveUserPlan derives
-- the plan from subscriptions only).
REVOKE UPDATE (plan, is_owner, staff_tier) ON public.profiles FROM authenticated;
REVOKE UPDATE (plan, is_owner, staff_tier) ON public.profiles FROM anon;

-- Extend the existing trigger (0021 is the previous definition; this
-- supersedes it — plan joins is_owner / staff_tier in the freeze).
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
