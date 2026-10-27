-- War Room member photos: everyone can set their own photo icon.
-- The client uploads the image to the war-room storage bucket and stores the
-- public URL here. No RLS policies: rows stay reachable only through the
-- /api/war-room/* server routes (service role), as with the rest of the room.

alter table public.agent_room_people
  add column if not exists avatar_url text;
