-- Apply after the service-owned game lookup, login log and automation writes.
-- No existing game, project, subscription or profile data is modified.
begin;
set local lock_timeout='3s';
revoke select on public.games from public,anon,authenticated;
revoke select(prompt,plan) on public.games from public,anon,authenticated;
grant select(id,user_id,project_id,creator,title,genre,emoji,gradient,plays,featured,
  created_at,updated_at,status,published,description,thumbnail_url)
  on public.games to anon,authenticated;
revoke all on public.admin_login_log from public,anon,authenticated;
revoke insert,update,delete,truncate on public.referrals,public.badges,public.user_badges
  from public,anon,authenticated;
revoke insert,update on public.agent_automations from public,anon,authenticated;
grant insert(user_id,agent_id,name,type,trigger_config,action_config,status),
  update(name,type,trigger_config,action_config,status)
  on public.agent_automations to authenticated;
grant select,insert,update,delete on public.games,public.admin_login_log,
  public.agent_automations,public.referrals,public.badges,public.user_badges to service_role;

drop policy if exists "Non-owner badges for visitors" on public.badges;
create policy "Non-owner badges for visitors" on public.badges
  as restrictive for select to anon using (
    key <> 'warp_owner' and tier::text <> 'owner' and requirement_type::text <> 'owner');
drop policy if exists "Owner badges require owner" on public.badges;
create policy "Owner badges require owner" on public.badges
  as restrictive for select to authenticated using (
    (key <> 'warp_owner' and tier::text <> 'owner' and requirement_type::text <> 'owner')
    or (select public.is_owner(auth.uid())));
drop policy if exists "Visible badge awards" on public.user_badges;
create policy "Visible badge awards" on public.user_badges
  as restrictive for select to anon,authenticated using (
    exists(select 1 from public.badges b where b.id=user_badges.badge_id));

create or replace function private.bw_active_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if current_setting('role',true) in ('anon','authenticated') and exists(
    select from public.account_moderation m where m.user_id=new.id
      and (m.status='banned' or (m.status='suspended'
        and (m.suspended_until is null or m.suspended_until>now()))))
  then raise exception 'Profile editing is unavailable for this account.' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function private.bw_active_profile() from public,anon,authenticated;
drop trigger if exists bw_active_profile on public.profiles;
create trigger bw_active_profile before insert or update on public.profiles
  for each row execute function private.bw_active_profile();

-- Mirror builderPlan and FREE_PROJECT_LIMIT, serializing simultaneous creates.
create or replace function private.bw_website_limit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and old.user_id is not distinct from new.user_id then return new; end if;
  if exists(select from public.platform_owners where user_id=new.user_id)
    or exists(select from public.subscriptions where user_id=new.user_id
      and (current_period_end is null or current_period_end>now())
      and (lower(trim(status::text)) in ('pro','premium','ultra')
        or (lower(trim(status::text))='active' and lower(trim(plan::text)) in ('pro','premium','ultra'))))
  then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
  if exists(select from public.projects where user_id=new.user_id offset 2 limit 1)
  then raise exception 'The Free plan includes up to 3 websites.' using errcode='P0001'; end if;
  return new;
end $$;
revoke all on function private.bw_website_limit() from public,anon,authenticated;
drop trigger if exists bw_website_limit on public.projects;
create trigger bw_website_limit before insert or update of user_id on public.projects
  for each row execute function private.bw_website_limit();

do $$ begin
  if exists(select from unnest(array['anon','authenticated']) r where
    has_column_privilege(r,'public.games','prompt','SELECT')
    or has_column_privilege(r,'public.games','plan','SELECT')
    or has_any_column_privilege(r,'public.admin_login_log','SELECT')
    or has_any_column_privilege(r,'public.referrals','INSERT')
    or has_any_column_privilege(r,'public.user_badges','INSERT')
    or has_column_privilege(r,'public.agent_automations','run_count','UPDATE')
    or has_column_privilege(r,'public.agent_automations','last_run','INSERT'))
    or not has_column_privilege('authenticated','public.games','project_id','SELECT')
    or not has_column_privilege('service_role','public.games','plan','SELECT')
    or not has_column_privilege('service_role','public.agent_automations','last_run','UPDATE')
  then raise exception 'Public access verification failed'; end if;
end $$;
notify pgrst,'reload schema';
commit;
