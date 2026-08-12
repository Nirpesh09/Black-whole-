alter table public.broadcast_notifications replica identity full;
alter publication supabase_realtime add table public.broadcast_notifications;