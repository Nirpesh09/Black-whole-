-- Additive guard policies for the existing owned Black Whole database.
-- This phase changes access rules only; does not change or remove any rows.
begin;
set local lock_timeout = '3s';

-- Direct row reads must not bypass private/unlisted/password publication.
create or replace function private.bw_site_locked(_project_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_configs c
    where c.project_id = _project_id
      and upper(c.key) in ('ACCESS','VISIBILITY','SITE_ACCESS')
      and lower(c.value) in ('password','unlisted','private')
  )
$$;
revoke all on function private.bw_site_locked(uuid) from public;
grant execute on function private.bw_site_locked(uuid) to anon, authenticated, service_role;
-- Keep the Dec 17 restrictive SELECT/INSERT guards and extend membership
-- checks to message reads and changes, including the new row on update.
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
revoke insert, update, delete, truncate, trigger on public.durable_agent_runs, public.agent_runs from public, anon, authenticated;
grant select, insert, update, delete on public.durable_agent_runs, public.agent_runs to service_role;

-- Client telemetry must be recorded through the authenticated server.
revoke insert, update, delete, truncate, trigger on public.activity_log from public, anon, authenticated;
grant select, insert, update, delete on public.activity_log to service_role;

-- Old snapshots show grants on RPCs that are absent in the owned DB today.
-- If installed later, only the worker role may call the privileged meter.
do $$ declare r regprocedure;
begin
  for r in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='bw_meter_usage'
  loop
    execute format('revoke all on function %s from public,anon,authenticated',r);
    execute format('grant execute on function %s to service_role',r);
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;
