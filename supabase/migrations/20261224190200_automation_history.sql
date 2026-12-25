-- Project builds require project_id and a prompt. Standalone automations have
-- neither. Keep their results separate and record timing in the same transaction.
begin;
set local lock_timeout='3s';
create schema if not exists private;
create table if not exists public.agent_automation_history(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  agent_id uuid not null references public.agents(id) on delete cascade,
  automation_id uuid references public.agent_automations(id) on delete set null,
  status text not null check(status in ('failed','completed')),
  summary text not null,
  output text not null,
  duration_ms integer not null check(duration_ms>=0),
  created_at timestamptz not null default now()
);
create index if not exists bw_history_agent on public.agent_automation_history(agent_id,user_id,created_at desc);
create index if not exists bw_history_user on public.agent_automation_history(user_id);
create index if not exists bw_history_auto on public.agent_automation_history(automation_id);
alter table public.agent_automation_history enable row level security;
revoke all on public.agent_automation_history from public,anon,authenticated;
grant select on public.agent_automation_history to authenticated;
grant select,insert,delete on public.agent_automation_history to service_role;
drop policy if exists "Read own automation history" on public.agent_automation_history;
create policy "Read own automation history" on public.agent_automation_history for select to authenticated
  using(user_id=(select auth.uid()) and exists(
    select 1 from public.agents a where a.id=agent_id and a.user_id=(select auth.uid())));
create or replace function private.bw_record_automation() returns trigger language plpgsql
security invoker set search_path='' as $$
begin
  update public.agent_automations t set last_run=greatest(t.last_run,new.created_at),run_count=coalesce(t.run_count,0)+1
    where t.id=new.automation_id and t.agent_id=new.agent_id and t.user_id=new.user_id
      and exists(select 1 from public.agents a where a.id=t.agent_id and a.user_id=t.user_id);
  if not found then raise exception 'Automation unavailable' using errcode='42501'; end if;
  return new;
end $$;
revoke all on function private.bw_record_automation() from public,anon,authenticated;
grant execute on function private.bw_record_automation() to service_role;
drop trigger if exists bw_record_automation on public.agent_automation_history;
create trigger bw_record_automation after insert on public.agent_automation_history
  for each row execute function private.bw_record_automation();
notify pgrst,'reload schema';
commit;
