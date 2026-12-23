-- Read-only checks after the production repairs. No user records are returned.
with policies as (
 select c.relname,p.polname,p.polcmd from pg_policy p join pg_class c on c.oid=p.polrelid
 where c.relnamespace='public'::regnamespace and c.relrowsecurity and not p.polpermissive
   and 'authenticated'::regrole::oid=any(p.polroles)
)
select count(*) as checks, count(*) filter(where installed) as passed,
 coalesce(string_agg(protection,', ') filter (where installed is not true),'none') as failed
from (values
('locked_sites',exists(select from policies where relname='projects' and polname='Locked sites stay with their team' and polcmd='r')),
('project_chat',exists(select from policies where relname='messages' and polname='Only project members add messages' and polcmd='a')),
('self_moderation',(select count(*)=3 from policies where relname='account_moderation' and polname in
 ('No self moderation insert','No self moderation update','No self moderation delete'))),
('streak_guard',exists(select from pg_trigger where tgrelid=to_regclass('public.profiles') and tgname='bw_protect_profile_streak' and tgenabled in ('O','A'))),
('publish_log',exists(select from pg_class where oid=to_regclass('public.site_publish_log') and relrowsecurity
 and not has_table_privilege('authenticated',oid,'INSERT,UPDATE,DELETE,TRUNCATE')
 and not has_table_privilege('anon',oid,'INSERT,UPDATE,DELETE,TRUNCATE')
 and has_table_privilege('service_role',oid,'INSERT') and has_table_privilege('service_role',oid,'UPDATE'))),
('email_code_salt',exists(select from information_schema.columns where table_schema='public' and table_name='email_verifications' and column_name='code_salt')),
('shared_rate_limit',exists(select from pg_proc where pronamespace='public'::regnamespace and proname='bw_rate_limit_hit' and has_function_privilege('service_role',oid,'EXECUTE'))),
('new_badges',(select count(*)=8 from public.badges where key in
 ('calling_card','studio_trio','first_light','three_days','full_week','constellation','ten_projects','portfolio_live'))),
('reports_private',(select 'security_invoker=true'=any(reloptions)
 and not has_table_privilege('anon',oid,'select') and not has_table_privilege('authenticated',oid,'select')
 and has_table_privilege('service_role',oid,'select') from pg_class where oid='public.issue_reports_public'::regclass)),
('queue_and_monitoring',(select count(*)=3 from pg_policies where schemaname='public' and (tablename,policyname) in
 (('telegram_queue','service all'),('visitor_sessions','watcher_public_insert_sessions'),('watcher_errors','watcher_public_insert_errors'))
 and roles=array['service_role']::name[])),
('server_rpcs',(select count(*)=12 and bool_and(has_function_privilege('service_role',oid,'execute')
 and not has_function_privilege('anon',oid,'execute') and not has_function_privilege('authenticated',oid,'execute'))
 from pg_proc where pronamespace='public'::regnamespace and proname in ('bw_fable_record_usage','bw_fable_allowed','bw_fable_add_purchased',
 'bw_reconcile_build_credits','bw_reserve_credits','bw_refund_credits','bw_settle_credits',
 'bw_reserve_superagent_credits','bw_refund_superagent_credits','bw_settle_superagent_credits','ensure_profile_row','increment_game_plays'))),
('profile_privacy',(select count(*)=6 and bool_and(not has_column_privilege('anon','public.profiles',column_name,'select'))
 from information_schema.columns where table_schema='public' and table_name='profiles'
 and column_name in ('age','city','address','is_owner','plan','email_verified_at'))
 and exists(select from pg_policies where schemaname='public' and tablename='profiles' and policyname='Public profiles are viewable by everyone' and roles=array['anon']::name[])),
('profile_guard',exists(select from pg_trigger where tgrelid='public.profiles'::regclass and tgname='protect_profile_staff_fields' and tgenabled='O')),
('storage_scopes',(select count(*)=3 from pg_policies where schemaname='storage' and tablename='objects'
 and policyname in ('Screenshots are public to view','Users upload their own screenshots','Users upload their own avatars')
 and roles=array['authenticated']::name[] and concat(qual,with_check) like '%auth.uid%')),
('fable_gate',public.bw_fable_allowed(gen_random_uuid(),to_char(now(),'YYYY-MM')) is true
 and has_table_privilege('service_role','public.credits','UPDATE') and has_table_privilege('service_role','public.credits','INSERT')),
('role_helpers',(select count(*)=2 and bool_and(not prosecdef and not has_function_privilege('anon',oid,'execute')
 and has_function_privilege('service_role',oid,'execute')) from pg_proc where pronamespace='public'::regnamespace and proname in ('is_owner','staff_role')))
) as checks(protection,installed);
