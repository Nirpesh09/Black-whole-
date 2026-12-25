-- Optional team installations. Only respondToInvite may bind the verified user.
-- Changing an accepted user's role and removing the membership are still allowed.
begin;
set local lock_timeout='3s';
create schema if not exists private;
create or replace function private.bw_invitation_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if current_user in ('service_role','postgres') then return new; end if;
  if tg_op='INSERT' then
    if new.status is distinct from 'pending' or new.user_id is not null
       or new.accepted_at is not null or new.invited_by is distinct from auth.uid()
    then raise exception 'Send a pending invitation first' using errcode='42501'; end if;
  elsif new.email is distinct from old.email or new.project_id is distinct from old.project_id
     or new.user_id is distinct from old.user_id or new.invited_by is distinct from old.invited_by
     or new.accepted_at is distinct from old.accepted_at
     or (new.status is distinct from old.status and not (
        old.status='revoked' and new.status='pending' and new.user_id is null and new.accepted_at is null))
  then raise exception 'Only the invited user can accept an invitation' using errcode='42501'; end if;
  return new;
end $$;
revoke all on function private.bw_invitation_guard() from public,anon,authenticated;
do $$ begin
  if to_regclass('public.project_collaborators') is not null then
    drop trigger if exists bw_invitation_guard on public.project_collaborators;
    create trigger bw_invitation_guard before insert or update on public.project_collaborators
      for each row execute function private.bw_invitation_guard();
  end if;
end $$;
commit;
