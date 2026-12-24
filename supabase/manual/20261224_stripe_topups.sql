-- Optional legacy Stripe handler only. Does not activate checkout, change any
-- account balance on install, or infer grants from historical customer IDs.
begin;
set local lock_timeout='3s';
create schema if not exists private;
create table if not exists public.stripe_processed_events(
  event_id text primary key, event_type text not null, created_at timestamptz not null default now()
);
alter table public.stripe_processed_events enable row level security;
revoke all on public.stripe_processed_events from public, anon, authenticated;
grant select,insert,delete on public.stripe_processed_events to service_role;
create table if not exists private.bw_stripe_topups(
  intent text primary key,
  user_id uuid, bucket text, units bigint, total integer not null check(total>0),
  refunded integer not null default 0, lost integer not null default 0,
  credited bigint not null default 0
);
revoke all on private.bw_stripe_topups from public, anon, authenticated;
grant select,insert,update on private.bw_stripe_topups to service_role;
grant usage on schema private to service_role;

-- The event claim, order lock, ledger and balance adjustment commit together.
-- Accept cumulative refunds and final losses in either delivery order. No
-- credit is removed unless a verified grant exists for this payment intent.
create or replace function public.bw_stripe_topup(
  p_event text, p_kind text, p_intent text, p_total integer, p_loss integer,
  p_user uuid default null, p_bucket text default null, p_units bigint default null
) returns text language plpgsql security invoker set search_path='' as $$
declare
  t private.bw_stripe_topups%rowtype;
  target bigint;
  amount bigint;
  prior bigint;
begin
  if p_event is null or p_event !~ '^evt_[a-zA-Z0-9_]+$' or p_intent is null or p_intent !~ '^pi_[a-zA-Z0-9_]+$'
     or p_kind is null or p_kind not in ('grant','refund','lost') or p_total is null or p_total<=0
     or p_loss is null or p_loss not between 0 and p_total then raise exception 'invalid stripe event'; end if;
  insert into public.stripe_processed_events(event_id,event_type) values(p_event,p_kind) on conflict do nothing;
  if not found then return 'duplicate'; end if;
  insert into private.bw_stripe_topups(intent,total) values(p_intent,p_total) on conflict do nothing;
  select * into t from private.bw_stripe_topups where intent=p_intent for update;
  if t.total <> p_total then raise exception 'amount mismatch'; end if;
  if p_kind='grant' then
    if p_bucket is null or p_bucket not in ('build','ultra','fable') or p_units is null or p_units<=0 or p_user is null or p_loss<>0
      then raise exception 'invalid grant'; end if;
    if t.user_id is not null then
      if (t.user_id,t.bucket,t.units) is distinct from (p_user,p_bucket,p_units) then raise exception 'grant mismatch'; end if;
      return 'duplicate';
    end if;
    t.user_id:=p_user; t.bucket:=p_bucket; t.units:=p_units;
  elsif p_kind='refund' then t.refunded:=greatest(t.refunded,p_loss);
  else t.lost:=greatest(t.lost,p_loss);
  end if;
  target:=coalesce(floor(t.units::numeric*greatest(0::bigint,t.total::bigint-t.refunded-t.lost)/t.total),0);
  amount:=target-t.credited;
  update private.bw_stripe_topups set user_id=t.user_id, bucket=t.bucket, units=t.units,
    refunded=t.refunded,lost=t.lost,credited=target where intent=p_intent;
  if t.user_id is null then return 'no-matching-grant'; end if;
  if amount=0 then return 'unchanged'; end if;
  insert into public.credits(user_id) values(t.user_id) on conflict(user_id) do nothing;
  select coalesce(case t.bucket when 'build' then balance when 'ultra' then ultra_balance else fable_purchased_usd_microcents end,0)
    into strict prior from public.credits where user_id=t.user_id for update;
  amount:=greatest(-prior,amount);
  update public.credits set
    balance=case when t.bucket='build' then prior+amount else balance end,
    ultra_balance=case when t.bucket='ultra' then prior+amount else ultra_balance end,
    fable_purchased_usd_microcents=case when t.bucket='fable' then prior+amount else fable_purchased_usd_microcents end
    where user_id=t.user_id;
  insert into public.credit_ledger(user_id,delta,kind,reason)
    values(t.user_id,case when t.bucket='build' then amount else 0 end,
      case when p_kind='grant' then 'purchase' else 'refund' end,'Stripe '||p_kind||' '||t.bucket||' '||amount||' '||p_intent);
  return 'applied';
end $$;
revoke all on function public.bw_stripe_topup(text,text,text,integer,integer,uuid,text,bigint) from public, anon, authenticated;
grant execute on function public.bw_stripe_topup(text,text,text,integer,integer,uuid,text,bigint) to service_role;
notify pgrst,'reload schema';
commit;
