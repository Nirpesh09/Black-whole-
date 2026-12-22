-- Read-only installation checks for the external Supabase SQL editor.
-- These return no user data. A true result confirms the named objects are
-- installed, not that every possible client interaction has been tested.
with policies as (
  select c.relname, p.polname, p.polcmd
  from pg_catalog.pg_policy p
  join pg_catalog.pg_class c on c.oid = p.polrelid
  where c.relnamespace = 'public'::regnamespace
    and c.relrowsecurity and not p.polpermissive
    and 'authenticated'::regrole::oid = any(p.polroles)
)
select
  exists (select from policies where relname = 'projects' and polcmd = 'r'
    and polname = 'Locked sites stay with their team') as locked_sites,
  exists (select from policies where relname = 'messages' and polcmd = 'a'
    and polname = 'Only project members add messages') as project_chat,
  (select count(*) = 3 from policies where relname = 'account_moderation'
    and (polname, polcmd) in (('No self moderation insert', 'a'),
      ('No self moderation update', 'w'), ('No self moderation delete', 'd'))) as self_moderation,
  exists (select from pg_catalog.pg_trigger where tgrelid = to_regclass('public.profiles')
    and tgname = 'bw_protect_profile_streak' and tgenabled in ('O', 'A')) as streak_guard,
  exists (select from pg_catalog.pg_class where oid = to_regclass('public.site_publish_log')
    and relrowsecurity and not has_table_privilege('authenticated', oid, 'INSERT, UPDATE, DELETE, TRUNCATE')
    and not has_table_privilege('anon', oid, 'INSERT, UPDATE, DELETE, TRUNCATE')
    and has_table_privilege('service_role', oid, 'INSERT')
    and has_table_privilege('service_role', oid, 'UPDATE')) as publish_log,
  exists (select from information_schema.columns where table_schema = 'public'
    and table_name = 'email_verifications' and column_name = 'code_salt') as email_code_salt,
  exists (select from pg_catalog.pg_proc where pronamespace = 'public'::regnamespace
    and proname = 'bw_rate_limit_hit' and has_function_privilege('service_role', oid, 'EXECUTE')) as shared_rate_limit;
