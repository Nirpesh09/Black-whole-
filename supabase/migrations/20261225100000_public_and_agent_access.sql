-- Bring fresh and managed installs in line with Black Whole's active external database.
-- Deploy the service-owned game/agent reads and writes before running this migration.
-- No content, billing rows or existing project memberships are rewritten.
begin;
set local lock_timeout='3s';
create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

-- Anonymous showcase clients need a narrow list of published cards only.
alter table public.projects enable row level security;
revoke select on public.projects from public, anon;
revoke select (published_html,preview_html,prompt) on public.projects from public, anon;
grant select(id,name,slug,updated_at,user_id,published) on public.projects to anon;
grant select on public.projects to service_role;
create or replace function private.bw_site_locked(_project_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_configs c
    where c.project_id = _project_id
      and upper(btrim(c.key)) in ('ACCESS','VISIBILITY','SITE_ACCESS')
      and lower(btrim(c.value)) in ('password','unlisted','private')
  )
$$;
revoke all on function private.bw_site_locked(uuid) from public;
grant execute on function private.bw_site_locked(uuid) to anon, authenticated, service_role;
-- True when the user is an accepted collaborator (false where the app has no
-- collaborators table).
DO $do$
BEGIN
  IF to_regclass('public.project_collaborators') IS NOT NULL THEN
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION private.bw_project_collaborator(_project_id uuid, _user_id uuid)
      RETURNS boolean
      LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path = ''
      AS $body$
        SELECT _user_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.project_collaborators pc
          WHERE pc.project_id = _project_id
            AND pc.user_id = _user_id
            AND pc.status = 'accepted'
        )
      $body$
    $fn$;
  ELSE
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION private.bw_project_collaborator(_project_id uuid, _user_id uuid)
      RETURNS boolean
      LANGUAGE sql STABLE
      SET search_path = ''
      AS $body$ SELECT false $body$
    $fn$;
  END IF;
END
$do$;

-- True when the user owns the project or is an accepted collaborator.
CREATE OR REPLACE FUNCTION private.bw_project_member(_project_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT _user_id IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.projects p WHERE p.id = _project_id AND p.user_id = _user_id)
    OR private.bw_project_collaborator(_project_id, _user_id)
  )
$$;

REVOKE ALL ON FUNCTION private.bw_site_locked(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.bw_project_collaborator(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.bw_project_member(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.bw_site_locked(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.bw_project_collaborator(uuid, uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.bw_project_member(uuid, uuid) TO anon, authenticated, service_role;

-- 1. Password-protected sites are not readable straight from the database --
-- Visitors never need the stored page: the app serves it itself after the
-- password check. Owners and collaborators keep full access.


DROP POLICY IF EXISTS "Locked sites stay with their team" ON public.projects;
CREATE POLICY "Locked sites stay with their team" ON public.projects
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR NOT private.bw_site_locked(id)
    OR private.bw_project_collaborator(id, (SELECT auth.uid()))
  );

-- 2. Only people currently on a project can add messages to it ------------
DROP POLICY IF EXISTS "Only project members add messages" ON public.messages;
CREATE POLICY "Only project members add messages" ON public.messages
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (private.bw_project_member(project_id, (SELECT auth.uid())));

CREATE OR REPLACE FUNCTION public.bw_protect_profile_streak()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.activity_streak := 0;
      NEW.last_active_on := NULL;
    ELSE
      NEW.activity_streak := OLD.activity_streak;
      NEW.last_active_on := OLD.last_active_on;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.bw_protect_profile_streak() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS bw_protect_profile_streak ON public.profiles;
CREATE TRIGGER bw_protect_profile_streak
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.bw_protect_profile_streak();

-- A direct profile read cannot disclose another user's plan or staff information.
alter table public.profiles enable row level security;
revoke select on public.profiles from public,anon;
revoke select(plan,user_role,staff_tier,is_owner,email_verified_at,age,address,city) on public.profiles from public,anon;
grant select(id,display_name,avatar_url,username,bio,tagline,banner_url,location,website_url,created_at,activity_streak,is_public) on public.profiles to anon;
drop policy if exists "Private profiles for authenticated owners" on public.profiles;
create policy "Private profiles for authenticated owners" on public.profiles as restrictive for select to authenticated
  using(id=(select auth.uid()));
drop policy if exists "Public directory entries only" on public.profiles;
create policy "Public directory entries only" on public.profiles as restrictive for select to anon
  using(is_public is true);
revoke all on public.issue_reports from public,anon,authenticated;
grant select,insert,update,delete on public.issue_reports to service_role;
do $$ begin
  if to_regclass('public.issue_reports_public') is not null then
    revoke all on public.issue_reports_public from public,anon,authenticated;
  end if;
  if to_regclass('public.durable_agent_runs') is not null then
    revoke insert,update,delete,truncate,trigger on public.durable_agent_runs from public,anon,authenticated;
    grant select,insert,update,delete on public.durable_agent_runs to service_role;
  end if;
end $$;

drop policy if exists "Current team reads messages" on public.messages;
create policy "Current team reads messages" on public.messages
  as restrictive for select to authenticated
  using (private.bw_project_member(project_id,(select auth.uid())));
drop policy if exists "Current team updates messages" on public.messages;
create policy "Current team updates messages" on public.messages
  as restrictive for update to authenticated
  using (private.bw_project_member(project_id,(select auth.uid())))
  with check (private.bw_project_member(project_id,(select auth.uid())));
drop policy if exists "Current team deletes messages" on public.messages;
create policy "Current team deletes messages" on public.messages
  as restrictive for delete to authenticated
  using (private.bw_project_member(project_id,(select auth.uid())));

-- IDs that drive privileged external domain operations can be set by the
-- verified server connector, never through a user-writable config.
drop policy if exists "Server domain config insert" on public.project_configs;
create policy "Server domain config insert" on public.project_configs
  as restrictive for insert to authenticated
  with check (private.bw_project_member(project_id,(select auth.uid()))
    and upper(key) not in ('CUSTOM_DOMAIN','CUSTOM_DOMAIN_CF_ID','CUSTOM_DOMAIN_BINDING'));
drop policy if exists "Server domain config update" on public.project_configs;
create policy "Server domain config update" on public.project_configs
  as restrictive for update to authenticated
  using (private.bw_project_member(project_id,(select auth.uid()))
    and upper(key) not in ('CUSTOM_DOMAIN','CUSTOM_DOMAIN_CF_ID','CUSTOM_DOMAIN_BINDING'))
  with check (private.bw_project_member(project_id,(select auth.uid()))
    and upper(key) not in ('CUSTOM_DOMAIN','CUSTOM_DOMAIN_CF_ID','CUSTOM_DOMAIN_BINDING'));
drop policy if exists "Server domain config delete" on public.project_configs;
create policy "Server domain config delete" on public.project_configs
  as restrictive for delete to authenticated
  using (private.bw_project_member(project_id,(select auth.uid()))
    and upper(key) not in ('CUSTOM_DOMAIN','CUSTOM_DOMAIN_CF_ID','CUSTOM_DOMAIN_BINDING'));

-- Match the child row's agent to its owner; prevent cross-account linkage.
drop policy if exists "Memory agent belongs to caller" on public.agent_memory;
create policy "Memory agent belongs to caller" on public.agent_memory
  as restrictive for all to authenticated
  using (exists(select 1 from public.agents a where a.id=agent_memory.agent_id and a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.agents a where a.id=agent_memory.agent_id and a.user_id=(select auth.uid())));
drop policy if exists "Thread agent belongs to caller" on public.agent_threads;
create policy "Thread agent belongs to caller" on public.agent_threads
  as restrictive for all to authenticated
  using (agent_id is null or exists(select 1 from public.agents a where a.id=agent_threads.agent_id and a.user_id=(select auth.uid())))
  with check (agent_id is null or exists(select 1 from public.agents a where a.id=agent_threads.agent_id and a.user_id=(select auth.uid())));
drop policy if exists "Automation agent belongs to caller" on public.agent_automations;
create policy "Automation agent belongs to caller" on public.agent_automations
  as restrictive for all to authenticated
  using (exists(select 1 from public.agents a where a.id=agent_automations.agent_id and a.user_id=(select auth.uid())))
  with check (exists(select 1 from public.agents a where a.id=agent_automations.agent_id and a.user_id=(select auth.uid())));

-- Durable and background execution state is changed solely by the API's
-- service-role worker. Preserve any legitimate owner SELECT permissions.
revoke insert, update, delete, truncate, trigger on public.agent_runs from public, anon, authenticated;
grant select, insert, update, delete on public.agent_runs to service_role;

-- Client telemetry must be recorded through the authenticated server.
revoke insert, update, delete, truncate, trigger on public.activity_log from public, anon, authenticated;
grant select, insert, update, delete on public.activity_log to service_role;

-- Old snapshots show grants on RPCs that are absent in the owned DB today.
-- If installed later, only the worker role may call the privileged meter.
do $$ declare r regprocedure;
begin
  for r in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('bw_meter_usage','bw_identity')
  loop
    execute format('revoke all on function %s from public,anon,authenticated',r);
    execute format('grant execute on function %s to service_role',r);
  end loop;
end $$;
drop policy if exists "Agent message owner linkage" on public.agent_messages;
create policy "Agent message owner linkage" on public.agent_messages
  as restrictive for all to authenticated
  using (
    exists(select 1 from public.agents a where a.id=agent_messages.agent_id and a.user_id=(select auth.uid()))
    and (thread_id is null or exists(select 1 from public.agent_threads t where t.id=agent_messages.thread_id and t.user_id=(select auth.uid()) and t.agent_id=agent_messages.agent_id))
  )
  with check (
    exists(select 1 from public.agents a where a.id=agent_messages.agent_id and a.user_id=(select auth.uid()))
    and (thread_id is null or exists(select 1 from public.agent_threads t where t.id=agent_messages.thread_id and t.user_id=(select auth.uid()) and t.agent_id=agent_messages.agent_id))
  );
drop policy if exists "Clients insert user messages only" on public.agent_messages;
create policy "Clients insert user messages only" on public.agent_messages
  as restrictive for insert to authenticated with check(role='user');
drop policy if exists "Clients update user messages only" on public.agent_messages;
create policy "Clients update user messages only" on public.agent_messages
  as restrictive for update to authenticated using(role='user') with check(role='user');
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

-- An editor cannot silently replace an owner's linked GitHub destination.
create or replace function private.bw_project_binding_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if current_user in ('authenticated','anon') and (
    new.user_id is distinct from old.user_id or
    ((new.github_repo is distinct from old.github_repo or new.github_sync is distinct from old.github_sync)
       and old.user_id is distinct from auth.uid()))
  then raise exception 'Only the owner can change the repository.' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function private.bw_project_binding_guard() from public,anon,authenticated;
drop trigger if exists bw_project_binding_guard on public.projects;
create trigger bw_project_binding_guard before update on public.projects for each row execute function private.bw_project_binding_guard();

do $$ begin
  if has_column_privilege('anon','public.projects','published_html','SELECT')
    or has_column_privilege('anon','public.projects','preview_html','SELECT')
    or has_column_privilege('anon','public.profiles','plan','SELECT')
    or not has_column_privilege('anon','public.projects','slug','SELECT')
  then raise exception 'Unexpected public permissions'; end if;
end $$;
notify pgrst,'reload schema';
commit;
