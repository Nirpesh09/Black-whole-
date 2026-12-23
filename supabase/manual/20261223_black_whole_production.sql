-- Dashboard reference for the 23 December production repairs. Targets the
-- existing external Black Whole schema and its named policies. The five
-- 20261217 access guards were already installed. This file has no user data.
-- Apply the separate 20261223_fable_metering file after the Fable columns.
begin;
set local lock_timeout='3s';
alter table public.email_verifications add column if not exists code_salt text;
revoke all on public.email_verifications from public,anon,authenticated;
grant select,insert,update,delete on public.email_verifications to service_role;

create table if not exists public.rate_limit_hits (
  key text not null, window_start timestamptz not null,
  hits integer not null default 0, updated_at timestamptz not null default now(),
  primary key(key,window_start)
);
alter table public.rate_limit_hits enable row level security;
revoke all on public.rate_limit_hits from public, anon, authenticated;
grant select,insert,update,delete on public.rate_limit_hits to service_role;
create index if not exists rate_limit_hits_window_idx on public.rate_limit_hits(window_start);
create or replace function public.bw_rate_limit_hit(p_key text,p_window_ms bigint)
returns integer language plpgsql security invoker set search_path='' as $$
declare w timestamptz; c integer;
begin
  if p_window_ms is null or p_window_ms<1000 then p_window_ms:=60000; end if;
  w:=to_timestamp(floor(extract(epoch from now())*1000/p_window_ms)*p_window_ms/1000);
  insert into public.rate_limit_hits as r(key,window_start,hits)
  values(left(p_key,200),w,1)
  on conflict(key,window_start) do update set hits=r.hits+1,updated_at=now() returning r.hits into c;
  return c;
end $$;
create or replace function public.bw_rate_limit_sweep() returns integer
language plpgsql security invoker set search_path='' as $$
declare removed integer;
begin
  delete from public.rate_limit_hits where window_start < now()-interval '1 day';
  get diagnostics removed=row_count;
  return removed;
end $$;
revoke all on function public.bw_rate_limit_hit(text,bigint),public.bw_rate_limit_sweep() from public,anon,authenticated;
grant execute on function public.bw_rate_limit_hit(text,bigint),public.bw_rate_limit_sweep() to service_role;

insert into public.badges(key,name,description,icon_asset,tier,requirement_type,requirement_value,sort_order) values
('calling_card','Calling Card','Add a username, a photo and a bio to your profile.','bronze','bronze','profile_fields',3,11),
('studio_trio','Studio Trio','Create three projects in your workspace.','silver','silver','sites_generated',3,12),
('first_light','First Light','Publish your first site and keep it live.','silver','silver','clean_publishes',1,13),
('three_days','On a Roll','Visit your workspace three days in a row.','bronze','bronze','activity_streak',3,14),
('full_week','Seven Suns','Visit your workspace seven days in a row.','gold','gold','activity_streak',7,15),
('constellation','Constellation','Have three different published sites live at once.','platinum','platinum','clean_publishes',3,16),
('ten_projects','Tenfold','Create ten projects in your workspace.','gold','gold','sites_generated',10,17),
('portfolio_live','In Orbit','Complete your profile and have two sites live.','diamond','diamond','live_portfolio',3,18)
on conflict(key) do nothing;
notify pgrst,'reload schema';
commit;

-- Backend-only operations use the server client. Existing staff policies remain.
begin;
set local lock_timeout='3s';
alter view public.issue_reports_public set (security_invoker=true);
revoke all on public.issue_reports_public from public,anon,authenticated;
grant select on public.issue_reports_public to service_role;
revoke all on public.issue_reports from public,anon,authenticated;
grant select,insert,update,delete on public.issue_reports to service_role;
alter policy "service all" on public.telegram_queue to service_role;
revoke all on public.telegram_queue from public,anon,authenticated;
grant select,insert,update,delete on public.telegram_queue to service_role;
alter policy "watcher_public_insert_sessions" on public.visitor_sessions to service_role;
alter policy "watcher_public_insert_errors" on public.watcher_errors to service_role;
revoke all on public.visitor_sessions,public.watcher_errors from public,anon;
grant select,insert,update,delete on public.visitor_sessions,public.watcher_errors to service_role;
alter function public.durable_agent_touch() set search_path='';
revoke execute on function public.ensure_profile_row(), public.increment_game_plays(uuid),
  public.bw_reconcile_build_credits(uuid,integer),public.bw_reserve_credits(uuid,uuid,integer,integer,text),
  public.bw_refund_credits(uuid,uuid),public.bw_settle_credits(uuid,uuid),
  public.bw_reserve_superagent_credits(uuid,uuid,integer,integer,text),
  public.bw_refund_superagent_credits(uuid,uuid),public.bw_settle_superagent_credits(uuid,uuid)
from public,anon,authenticated;
grant execute on function public.ensure_profile_row(),public.increment_game_plays(uuid),
  public.bw_reconcile_build_credits(uuid,integer),public.bw_reserve_credits(uuid,uuid,integer,integer,text),
  public.bw_refund_credits(uuid,uuid),public.bw_settle_credits(uuid,uuid),
  public.bw_reserve_superagent_credits(uuid,uuid,integer,integer,text),
  public.bw_refund_superagent_credits(uuid,uuid),public.bw_settle_superagent_credits(uuid,uuid)
to service_role;
notify pgrst,'reload schema';
commit;

-- Keep the creator directory readable through its narrow anonymous projection.
-- Signed-in users see their own private profile. Grant no private columns to guests.
begin;
set local lock_timeout='3s';
alter table public.profiles add column if not exists age integer, add column if not exists city text,
  add column if not exists address text, add column if not exists provider_synced_at timestamptz;
revoke all on public.profiles from public,anon;
grant select(id,display_name,avatar_url,username,bio,tagline,banner_url,location,website_url,created_at,activity_streak,is_public) on public.profiles to anon;
alter policy "Public profiles are viewable by everyone" on public.profiles to anon using (is_public is true);
alter policy "Users manage own profile" on public.profiles to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()));
create or replace view public.public_profiles with (security_invoker=true) as
  select id,display_name,avatar_url,username,bio,tagline,banner_url,location,website_url,created_at,activity_streak
  from public.profiles where is_public=true;
revoke all on public.public_profiles from public,anon,authenticated;
grant select on public.public_profiles to anon,authenticated,service_role;
create or replace function public.protect_profile_staff_fields() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if current_user in ('authenticated','anon') then
    if tg_op='INSERT' then
      new.plan:='free'; new.is_owner:=false; new.staff_tier:=null;
      new.email_verified_at:=null; new.created_at:=now(); new.auth_provider:=null; new.provider_synced_at:=null;
    else
      new.plan:=old.plan; new.is_owner:=old.is_owner; new.staff_tier:=old.staff_tier;
      new.email_verified_at:=old.email_verified_at; new.created_at:=old.created_at;
      new.auth_provider:=old.auth_provider; new.provider_synced_at:=old.provider_synced_at;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.protect_profile_staff_fields() from public,anon,authenticated;
create or replace trigger protect_profile_staff_fields before insert or update on public.profiles
  for each row execute function public.protect_profile_staff_fields();
create or replace function private.bw_username_taken(_username text) returns boolean
language sql stable security definer set search_path='' as $$
  select (select auth.uid()) is not null and exists(select from public.profiles
    where lower(username)=lower(_username) and id<>(select auth.uid()));
$$;
revoke all on function private.bw_username_taken(text) from public,anon;
grant execute on function private.bw_username_taken(text) to authenticated;
create or replace function public.username_taken(_username text,_except uuid) returns boolean
language sql stable security invoker set search_path='' as $$
  select case when _except=(select auth.uid()) then private.bw_username_taken(_username) else true end;
$$;
revoke all on function public.username_taken(text,uuid) from public,anon;
grant execute on function public.username_taken(text,uuid) to authenticated;
do $$ begin
  if has_column_privilege('anon','public.profiles','age','select')
    or has_column_privilege('anon','public.profiles','address','select')
    or has_column_privilege('anon','public.profiles','city','select')
    or has_column_privilege('anon','public.profiles','plan','select')
    or has_column_privilege('anon','public.profiles','staff_tier','select')
  then raise exception 'Private profile columns must remain private'; end if;
end $$;
notify pgrst,'reload schema';
commit;

-- Public object links remain usable. Listing and new uploads are owner-scoped.
begin;
set local lock_timeout='3s';
alter policy "Screenshots are public to view" on storage.objects to authenticated
  using (bucket_id='screenshots' and owner=(select auth.uid()));
alter policy "Users upload their own screenshots" on storage.objects to authenticated
  with check (bucket_id='screenshots' and owner=(select auth.uid())
    and (string_to_array(name,'/'))[1] in ('agent','browser')
    and (string_to_array(name,'/'))[2]=(select auth.uid())::text
    and array_length(string_to_array(name,'/'),1)>=3);
alter policy "Users upload their own avatars" on storage.objects to authenticated
  with check (bucket_id='avatars' and owner=(select auth.uid())
    and storage.foldername(name)=array[(select auth.uid())::text]);
commit;
