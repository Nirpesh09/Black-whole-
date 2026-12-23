-- Applied after the spend and purchase columns. No payments or grants run here.
begin;
set local lock_timeout='3s';
create or replace function public.bw_fable_allowed(p_user_id uuid,p_period text)
returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce((select (case when fable_period=p_period then fable_usd_microcents else 0 end)<2000000 or fable_purchased_usd_microcents>0 from public.credits where user_id=p_user_id),true);
$$;
create or replace function public.bw_fable_add_purchased(p_user_id uuid,p_microcents bigint)
returns bigint language plpgsql security invoker set search_path='' as $$
declare remaining bigint;
begin
 if p_microcents is null or p_microcents<=0 then return 0; end if;
 insert into public.credits as c(user_id,fable_purchased_usd_microcents) values(p_user_id,p_microcents)
 on conflict(user_id) do update set fable_purchased_usd_microcents=c.fable_purchased_usd_microcents+excluded.fable_purchased_usd_microcents
 returning fable_purchased_usd_microcents into remaining;
 return remaining;
end $$;
create or replace function public.bw_fable_record_usage(p_user_id uuid,p_microcents bigint,p_period text)
returns bigint language plpgsql security invoker set search_path='' as $$
declare spent bigint; purchased bigint; base_used bigint; paid_used bigint;
begin
 if p_microcents is null or p_microcents<=0 then return 0; end if;
 if p_period is null or p_period!~'^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'Invalid monthly period'; end if;
 insert into public.credits(user_id) values(p_user_id) on conflict(user_id) do nothing;
 select case when fable_period=p_period then fable_usd_microcents else 0 end,fable_purchased_usd_microcents
 into strict spent,purchased from public.credits where user_id=p_user_id for update;
 base_used:=least(p_microcents,greatest(2000000-spent,0));
 paid_used:=least(p_microcents-base_used,greatest(purchased,0));
 update public.credits set fable_period=p_period,fable_usd_microcents=spent+base_used+paid_used,fable_purchased_usd_microcents=purchased-paid_used where user_id=p_user_id;
 return spent+base_used+paid_used;
end $$;
revoke all on function public.bw_fable_allowed(uuid,text),public.bw_fable_add_purchased(uuid,bigint),public.bw_fable_record_usage(uuid,bigint,text) from public,anon,authenticated;
grant execute on function public.bw_fable_allowed(uuid,text),public.bw_fable_add_purchased(uuid,bigint),public.bw_fable_record_usage(uuid,bigint,text) to service_role;
notify pgrst,'reload schema';
commit;
