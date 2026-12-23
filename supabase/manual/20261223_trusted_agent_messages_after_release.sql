-- Install ONLY after the server-owned assistant write change is deployed.
-- User messages remain insertable; owners can still read and delete their chat.
-- Existing messages are preserved and historical assistant provenance requires review.
begin;
set local lock_timeout='3s';
drop policy if exists "Agent message owner linkage" on public.agent_messages;
create policy "Agent message owner linkage" on public.agent_messages
  as restrictive for all to authenticated
  using (
    exists(select 1 from public.agents a where a.id=agent_messages.agent_id and a.user_id=(select auth.uid()))
    and (thread_id is null or exists(select 1 from public.agent_threads t where t.id=agent_messages.thread_id and t.user_id=(select auth.uid()) and t.agent_id=agent_messages.agent_id))
  )
  with check (
    exists(select 1 from public.agents a where a.id=agent_messages.agent_id and a.user_id=(select auth.uid()))
    and (thread_id is null or exists(select 1 from public.agent_threads t where t.id=agent_messages.thread_id and t.user_id=(select auth.uid()) and t.agent_id=agent_messages.agent_id))
  );
drop policy if exists "Clients insert user messages only" on public.agent_messages;
create policy "Clients insert user messages only" on public.agent_messages
  as restrictive for insert to authenticated with check(role='user');
drop policy if exists "Clients update user messages only" on public.agent_messages;
create policy "Clients update user messages only" on public.agent_messages
  as restrictive for update to authenticated using(role='user') with check(role='user');
notify pgrst,'reload schema';
commit;
