create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create table if not exists public.background_agent_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('build', 'superagent')),
  user_id uuid not null references auth.users(id) on delete cascade,
  thread_id uuid references public.agent_threads(id) on delete cascade,
  request_body jsonb not null,
  worker_origin text not null,
  worker_token uuid not null default gen_random_uuid(),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'completed', 'failed', 'stopped')),
  issue text,
  created_at timestamptz not null default now(),
  heartbeat_at timestamptz not null default now(),
  next_dispatch_at timestamptz not null default now()
);

create unique index if not exists background_agent_jobs_live_thread
  on public.background_agent_jobs (thread_id)
  where kind = 'superagent' and status in ('queued', 'running');
create unique index if not exists background_agent_jobs_live_build
  on public.background_agent_jobs (user_id, (request_body->>'projectId'))
  where kind = 'build' and status = 'queued';
create index if not exists background_agent_jobs_dispatch
  on public.background_agent_jobs (next_dispatch_at) where status = 'queued';
create index if not exists background_agent_jobs_thread_history
  on public.background_agent_jobs (thread_id, created_at desc);

create table if not exists public.background_agent_events (
  job_id uuid not null references public.background_agent_jobs(id) on delete cascade,
  seq integer not null,
  chunk text not null,
  primary key (job_id, seq)
);

alter table public.background_agent_jobs enable row level security;
alter table public.background_agent_events enable row level security;
revoke all on public.background_agent_jobs, public.background_agent_events from public, anon, authenticated;
grant select, insert, update, delete on public.background_agent_jobs, public.background_agent_events to service_role;

create or replace function public.dispatch_background_agent_job(job public.background_agent_jobs)
returns void language plpgsql set search_path = '' as $$
begin
  perform net.http_post(
    url := job.worker_origin ||
      case when job.kind = 'build' then '/api/agent-background' else '/api/superagent-chat' end,
    body := jsonb_build_object('jobId', job.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-agent-job-token', job.worker_token),
    timeout_milliseconds := 900000
  );
  update public.background_agent_jobs set next_dispatch_at = now() + interval '1 minute'
    where id = job.id;
end;
$$;

create or replace function public.enqueue_background_agent_job(
  p_id uuid, p_kind text, p_user_id uuid, p_thread_id uuid, p_body jsonb, p_origin text
) returns void language plpgsql set search_path = '' as $$
declare
  job public.background_agent_jobs;
  user_message jsonb;
begin
  if p_kind = 'build' then
    -- Release the previous job's unique key before creating the next run.
    update public.background_agent_jobs j
      set status = case when r.status in ('completed','stopped') then r.status else 'failed' end,
          heartbeat_at = now(), request_body = '{}'::jsonb
      from public.agent_runs r
      where r.id = j.id and j.kind = 'build' and j.status = 'queued'
        and j.user_id = p_user_id and j.request_body->>'projectId' = p_body->>'projectId'
        and r.status <> 'running';
  end if;

  insert into public.background_agent_jobs (id, kind, user_id, thread_id, request_body, worker_origin)
  values (p_id, p_kind, p_user_id, p_thread_id, p_body, p_origin)
  returning * into job;

  if p_kind = 'superagent' then
    select message.value into user_message
    from jsonb_array_elements(p_body->'messages') with ordinality as message(value, position)
    where message.value->>'role' = 'user'
    order by message.position desc
    limit 1;
    insert into public.agent_messages (agent_id, user_id, thread_id, role, content, tool_calls)
    select th.agent_id, th.user_id, th.id, 'user',
      coalesce((
        select string_agg(part.value->>'text', chr(10) order by part.position)
        from jsonb_array_elements(user_message->'parts') with ordinality as part(value, position)
        where part.value->>'type' = 'text'
      ), ''), coalesce(user_message->'parts', '[]'::jsonb)
    from public.agent_threads th
    where th.id = p_thread_id and th.user_id = p_user_id
      and th.agent_id::text = p_body->>'agentId';
    if not found then
      raise foreign_key_violation using message = 'Conversation not found';
    end if;
  end if;
  perform public.dispatch_background_agent_job(job);
end;
$$;

create or replace function public.sweep_background_agent_jobs()
returns void language plpgsql set search_path = '' as $$
declare
  job public.background_agent_jobs;
  abandoned_build record;
begin
  -- A SuperAgent worker can execute tools with external effects. Once claimed,
  -- an interrupted turn is recorded as failed instead of executing it twice.
  for job in
    update public.background_agent_jobs
      set status = 'failed', request_body = '{}'::jsonb, heartbeat_at = now(),
          issue = case when status = 'queued' then 'The server could not start this run. Please try again.'
            else 'The server interrupted this run. Review the saved progress before trying again.' end
      where kind = 'superagent' and
        ((status = 'running' and heartbeat_at < now() - interval '2 minutes') or
         (status = 'queued' and created_at < now() - interval '15 minutes'))
      returning *
  loop
    perform public.bw_refund_superagent_credits(job.user_id, job.id);
  end loop;

  for abandoned_build in
    update public.agent_runs r
      set status = 'failed', error = 'The server could not finish this run. Saved changes are still available.',
          current_step = 'Failed', updated_at = now(), completed_at = now()
      from public.background_agent_jobs j
      where r.id = j.id and j.kind = 'build' and r.status = 'running'
        and r.updated_at < now() - interval '45 seconds'
        and j.created_at < now() - interval '24 hours'
      returning r.id, r.user_id
  loop
    perform public.bw_refund_credits(abandoned_build.user_id, abandoned_build.id);
  end loop;

  update public.background_agent_jobs j
    set status = case when r.status in ('completed','stopped') then r.status else 'failed' end,
        heartbeat_at = now(), request_body = '{}'::jsonb
    from public.agent_runs r where r.id = j.id and j.kind = 'build'
      and j.status = 'queued' and r.status <> 'running';

  delete from public.background_agent_jobs j
    where (j.status in ('completed', 'failed', 'stopped') and j.heartbeat_at < now() - interval '7 days')
      or (j.kind = 'build' and not exists (select 1 from public.agent_runs r where r.id = j.id));

  for job in
    select j.* from public.background_agent_jobs j
    left join public.agent_runs r on j.kind = 'build' and r.id = j.id
    where j.status = 'queued' and j.next_dispatch_at <= now() and (
      j.kind = 'superagent' or (r.status = 'running' and r.updated_at < now() - interval '45 seconds')
    )
    order by j.next_dispatch_at
    limit 20
    for update of j skip locked
  loop
    perform public.dispatch_background_agent_job(job);
  end loop;
end;
$$;

revoke execute on function public.dispatch_background_agent_job(public.background_agent_jobs) from public, anon, authenticated;
revoke execute on function public.enqueue_background_agent_job(uuid, text, uuid, uuid, jsonb, text) from public, anon, authenticated;
revoke execute on function public.sweep_background_agent_jobs() from public, anon, authenticated;
grant execute on function public.dispatch_background_agent_job(public.background_agent_jobs) to service_role;
grant execute on function public.enqueue_background_agent_job(uuid, text, uuid, uuid, jsonb, text) to service_role;

select cron.schedule('black-whole-background-agent-jobs', '* * * * *', 'select public.sweep_background_agent_jobs()');

notify pgrst, 'reload schema';
