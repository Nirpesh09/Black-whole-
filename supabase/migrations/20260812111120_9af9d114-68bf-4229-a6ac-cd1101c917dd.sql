create policy "Admins view webhook events" on public.webhook_events
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
grant select on public.webhook_events to authenticated;