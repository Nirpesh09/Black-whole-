-- Lovable Normal Agent worker. pg_net owns the HTTP request after commit.
create extension if not exists pg_net;
create extension if not exists pg_cron;
create schema if not exists normal_agent_private;
revoke all on schema normal_agent_private from public, anon, authenticated;

create table normal_agent_private.jobs (
  run_id uuid primary key references public.agent_runs(id) on delete cascade,
  project_id uuid not null unique,
  owner_id uuid not null,
  origin text not null,
  payload jsonb not null,
  ticket uuid,
  sent_at timestamptz,
  deliveries integer not null default 0
);
revoke all on normal_agent_private.jobs from public, anon, authenticated;

-- Legacy databases can have permissive owner policies on agent_runs. Only
-- the authenticated server endpoints can create, modify or cancel worker runs.
create policy normal_worker_insert on public.agent_runs as restrictive for insert to authenticated, anon
  with check ((progress->>'executor') is distinct from 'server');
create policy normal_worker_update on public.agent_runs as restrictive for update to authenticated, anon
  using ((progress->>'executor') is distinct from 'server')
  with check ((progress->>'executor') is distinct from 'server');
create policy normal_worker_delete on public.agent_runs as restrictive for delete to authenticated, anon
  using ((progress->>'executor') is distinct from 'server');

create function normal_agent_private.dispatch(p_run uuid) returns void
language plpgsql set search_path = '' as $$
declare job normal_agent_private.jobs;
begin
  update normal_agent_private.jobs set ticket = gen_random_uuid(),
    sent_at = now(), deliveries = deliveries + 1 where run_id = p_run returning * into strict job;
  perform net.http_post(url := job.origin || '/api/agent-background?worker=1',
    headers := jsonb_build_object('Content-Type','application/json','x-normal-job-ticket',job.ticket),
    body := jsonb_build_object('runId',p_run), timeout_milliseconds := 900000);
end $$;

create function public.enqueue_normal_agent(p_run uuid, p_owner uuid, p_origin text, p_body jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare run public.agent_runs;
begin
  select * into strict run from public.agent_runs where id = p_run and user_id = p_owner
    and status = 'running' and progress->>'executor' = 'server' for update;
  if p_origin !~ '^https://[a-zA-Z0-9.-]+$' or
    (p_body->>'projectId') is distinct from run.project_id::text then
    raise exception 'Invalid job target';
  end if;
  insert into normal_agent_private.jobs(run_id, project_id, owner_id, origin, payload)
    values(p_run, run.project_id, p_owner, p_origin, p_body);
  update public.agent_runs set current_step = 'Queued', updated_at = now() where id = p_run;
  perform normal_agent_private.dispatch(p_run);
end $$;

-- Consume the single-use delivery ticket before releasing any job context.
create function public.take_normal_agent(p_run uuid, p_ticket uuid)
returns jsonb language sql security definer set search_path = '' as $$
  update normal_agent_private.jobs j set ticket = null from public.agent_runs r
  where j.run_id = p_run and j.ticket = p_ticket and r.id = j.run_id
    and r.status = 'running' and r.user_id = j.owner_id and r.project_id = j.project_id
  returning jsonb_build_object('body', j.payload, 'origin', j.origin);
$$;

create function normal_agent_private.retire() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from normal_agent_private.jobs where run_id = new.id;
  return new;
end $$;
create trigger retire_normal_agent after update of status on public.agent_runs for each row
  when (old.progress->>'executor' = 'server' and new.status <> 'running')
  execute function normal_agent_private.retire();

create function normal_agent_private.recover() returns void
language plpgsql set search_path = '' as $$
declare job record;
begin
  -- Cover an intake process that died between inserting the run, reserving
  -- credits and committing its queue transaction.
  for job in
    update public.agent_runs set status = 'failed', current_step = 'Submission interrupted',
      error = 'The server could not finish submitting this job.', completed_at = now(), updated_at = now()
    where status = 'running' and progress->>'executor' = 'server' and current_step = 'Preparing job'
      and updated_at < now() - interval '10 minutes'
    returning id as run_id, user_id as owner_id
  loop
    perform public.bw_refund_credits(job.owner_id, job.run_id);
  end loop;
  for job in select j.run_id, j.owner_id, j.deliveries
    from normal_agent_private.jobs j join public.agent_runs r on r.id = j.run_id
    where r.status = 'running' and j.sent_at < now() - interval '90 seconds'
      and r.updated_at < now() - interval '90 seconds'
    order by j.sent_at limit 20 for update of r, j skip locked
  loop
    if job.deliveries < 3 then
      perform normal_agent_private.dispatch(job.run_id);
    else
      update public.agent_runs set status = 'failed', current_step = 'Worker unavailable',
        error = 'The server worker stopped responding after two recovery attempts.',
        completed_at = now(), updated_at = now() where id = job.run_id;
      perform public.bw_refund_credits(job.owner_id, job.run_id);
    end if;
  end loop;
end $$;

revoke all on function public.enqueue_normal_agent(uuid,uuid,text,jsonb),
  public.take_normal_agent(uuid,uuid) from public, anon, authenticated;
grant execute on function public.enqueue_normal_agent(uuid,uuid,text,jsonb),
  public.take_normal_agent(uuid,uuid) to service_role;
select cron.schedule('normal-agent-recovery','* * * * *','select normal_agent_private.recover()');
