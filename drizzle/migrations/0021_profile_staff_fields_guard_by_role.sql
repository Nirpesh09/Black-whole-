-- Signed-in and anonymous clients can never set the owner/staff ticks on a
-- profile. Server code (service role) and direct admin sessions can.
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
    else
      new.is_owner := old.is_owner;
      new.staff_tier := old.staff_tier;
    end if;
  end if;
  return new;
end;
$$;