-- Existing instructions continue to belong to Superagent.
alter table public.user_ai_instructions
  add column if not exists normal_instructions text not null default '',
  add column if not exists game_instructions text not null default '';
