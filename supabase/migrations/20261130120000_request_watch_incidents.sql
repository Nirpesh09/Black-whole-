-- Server-only coordination for the independent request watcher.
create table public.request_watch_incidents (
  fingerprint text primary key check (fingerprint ~ '^[a-f0-9]{64}$'),
  occurrences bigint not null default 1,
  last_seen_at timestamptz not null default now(),
  claim_token uuid,
  claimed_by text check (claimed_by in ('watcher', 'chatgpt', 'owner')),
  lease_until timestamptz,
  verified_at timestamptz,
  resolution_ref text check (length(resolution_ref) <= 200)
);

alter table public.request_watch_incidents enable row level security;
revoke all on public.request_watch_incidents from public, anon, authenticated;
grant select on public.request_watch_incidents to service_role;

create function public.request_watch_report(p_fingerprint text)
returns void language sql security definer set search_path = '' as $$
  insert into public.request_watch_incidents (fingerprint)
  values (p_fingerprint)
  on conflict (fingerprint) do update
  set occurrences = public.request_watch_incidents.occurrences + 1,
      last_seen_at = clock_timestamp();
$$;

create function public.request_watch_claim(p_fingerprint text, p_actor text)
returns uuid language sql security definer set search_path = '' as $$
  update public.request_watch_incidents
  set claim_token = gen_random_uuid(), claimed_by = p_actor,
      lease_until = clock_timestamp() + interval '30 minutes'
  where fingerprint = p_fingerprint
    and p_actor in ('watcher', 'chatgpt', 'owner')
    and verified_at is null
    and (lease_until is null or lease_until <= clock_timestamp())
  returning claim_token;
$$;

create function public.request_watch_finish(p_fingerprint text, p_token uuid, p_verified_ref text)
returns boolean language sql security definer set search_path = '' as $$
  with finished as (
    update public.request_watch_incidents
    set verified_at = case when p_verified_ref is not null then clock_timestamp() end,
        resolution_ref = p_verified_ref,
        claim_token = null, lease_until = null,
        claimed_by = case when p_verified_ref is not null then claimed_by end
    where fingerprint = p_fingerprint and claim_token = p_token
      and lease_until > clock_timestamp()
      and (p_verified_ref is null or length(trim(p_verified_ref)) between 1 and 200)
    returning 1
  )
  select exists (select 1 from finished);
$$;

revoke all on function public.request_watch_report(text) from public, anon, authenticated;
revoke all on function public.request_watch_claim(text, text) from public, anon, authenticated;
revoke all on function public.request_watch_finish(text, uuid, text) from public, anon, authenticated;
grant execute on function public.request_watch_report(text) to service_role;
grant execute on function public.request_watch_claim(text, text) to service_role;
grant execute on function public.request_watch_finish(text, uuid, text) to service_role;
