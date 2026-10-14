-- Game cover art: AI-generated thumbnails stored in the avatars bucket.
alter table public.games add column if not exists thumbnail_url text;
