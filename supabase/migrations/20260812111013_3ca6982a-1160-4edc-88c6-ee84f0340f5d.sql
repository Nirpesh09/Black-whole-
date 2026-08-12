create table if not exists public.badges(
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  description text not null,
  icon_asset text not null,
  tier text not null,
  requirement_type text not null,
  requirement_value integer not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
grant select on public.badges to authenticated, anon;
grant all on public.badges to service_role;
alter table public.badges enable row level security;
create policy "Anyone can view badges" on public.badges for select using (true);

create table if not exists public.user_badges(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  badge_id uuid not null references public.badges(id) on delete cascade,
  earned_at timestamptz not null default now(),
  unique (user_id, badge_id)
);
grant select on public.user_badges to authenticated;
grant all on public.user_badges to service_role;
alter table public.user_badges enable row level security;
create policy "Users view own badges" on public.user_badges for select to authenticated using (auth.uid() = user_id);

create table if not exists public.broadcast_notifications(
  id uuid primary key default gen_random_uuid(),
  image_url text,
  description text not null,
  sent_by uuid references auth.users(id),
  sent_at timestamptz not null default now(),
  active boolean not null default true
);
grant select on public.broadcast_notifications to authenticated;
grant all on public.broadcast_notifications to service_role;
alter table public.broadcast_notifications enable row level security;
create policy "Signed in users read active broadcasts" on public.broadcast_notifications
  for select to authenticated using (active = true);
create policy "Admins manage broadcasts" on public.broadcast_notifications
  for all to authenticated using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

create table if not exists public.broadcast_dismissals(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  broadcast_id uuid not null references public.broadcast_notifications(id) on delete cascade,
  dismissed_at timestamptz not null default now(),
  unique (user_id, broadcast_id)
);
grant select, insert on public.broadcast_dismissals to authenticated;
grant all on public.broadcast_dismissals to service_role;
alter table public.broadcast_dismissals enable row level security;
create policy "Users manage own dismissals" on public.broadcast_dismissals
  for select to authenticated using (auth.uid() = user_id);
create policy "Users insert own dismissals" on public.broadcast_dismissals
  for insert to authenticated with check (auth.uid() = user_id);

create table if not exists public.changelog_entries(
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  tag text not null default 'Update',
  published_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
grant select on public.changelog_entries to authenticated;
grant all on public.changelog_entries to service_role;
alter table public.changelog_entries enable row level security;
create policy "Signed in users read changelog" on public.changelog_entries for select to authenticated using (true);
create policy "Admins write changelog" on public.changelog_entries
  for all to authenticated using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

alter table public.profiles add column if not exists changelog_seen_at timestamptz;
alter table public.profiles add column if not exists last_active_on date;
alter table public.profiles add column if not exists activity_streak integer not null default 0;

insert into public.badges (key, name, description, icon_asset, tier, requirement_type, requirement_value, sort_order) values
  ('first_build','First Build','Generate your first real site with the Warp builder.','bronze','bronze','sites_generated',1,1),
  ('prolific_builder','Prolific Builder','Generate 25 real sites.','silver','silver','sites_generated',25,2),
  ('marathon_coder','Marathon Coder','Generate 100 real sites, or stay active 30 days in a row.','gold','gold','sites_generated',100,3),
  ('streak_30','Marathon Streak','Be active on the platform 30 days in a row.','gold','gold','activity_streak',30,4),
  ('perfectionist','Perfectionist','Publish 10 sites that built cleanly on the first generation.','platinum','platinum','clean_publishes',10,5),
  ('founder_tier','Founder Tier','One of the first 100 builders on Warp, or 500 sites generated.','diamond','diamond','founder',100,6)
on conflict (key) do nothing;

insert into public.changelog_entries (title, body, tag) values
  ('Achievement badges','Earn real badges for genuine milestones — from your first build to Founder Tier. Track progress on the new Badges page.','New'),
  ('What''s New bell','Every product update now lands here, with an unread dot until you read it.','New'),
  ('Clearer build errors','When a model cannot run, the builder now tells you exactly why instead of a generic failure.','Fix')
on conflict do nothing;