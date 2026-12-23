-- Production role lookups. The original public names and arguments stay intact.
-- The transaction aborts if the server can no longer identify every owner.
begin;
set local lock_timeout='3s';
create or replace function private.bw_staff_role(_user_id uuid) returns text
language sql stable security definer set search_path='' as $$
 select case
  when _user_id is null then null
  when _user_id is distinct from (select auth.uid())
    and coalesce(current_setting('role',true),'')<>'service_role'
    and not (session_user='postgres' and current_setting('role',true) in ('none','postgres')) then null
  when exists(select from public.platform_owners where user_id=_user_id) then 'owner'
  when exists(select from public.account_moderation m where m.user_id=_user_id
    and (m.status='banned' or (m.status='suspended' and (m.suspended_until is null or m.suspended_until>now())))) then null
  else (select r.role::text from public.user_roles r where r.user_id=_user_id
    and r.role::text in ('super_admin','admin','moderator')
    order by case r.role::text when 'super_admin' then 1 when 'admin' then 2 else 3 end limit 1)
 end;
$$;
revoke all on function private.bw_staff_role(uuid) from public,anon;
grant execute on function private.bw_staff_role(uuid) to authenticated,service_role;

create or replace function public.staff_role(_user_id uuid) returns text
language sql stable security invoker set search_path='' as $$
 select case when current_user in ('service_role','postgres') or _user_id=(select auth.uid())
   then private.bw_staff_role(_user_id) else null end;
$$;
create or replace function public.is_owner(_user_id uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select coalesce(public.staff_role(_user_id)='owner',false);
$$;
revoke all on function public.is_owner(uuid),public.staff_role(uuid) from public,anon;
grant execute on function public.is_owner(uuid),public.staff_role(uuid) to authenticated,service_role;

set local role service_role;
do $$ begin
 if not exists(select from public.platform_owners) or exists(select from public.platform_owners
   where public.is_owner(user_id) is not true or public.staff_role(user_id) is distinct from 'owner')
 then raise exception 'Owner access check failed'; end if;
end $$;
set local role authenticated;
do $$ begin
 if public.is_owner(gen_random_uuid()) or public.staff_role(gen_random_uuid()) is not null or public.is_owner(null)
 then raise exception 'Account isolation check failed'; end if;
end $$;
reset role;
notify pgrst,'reload schema';
commit;
