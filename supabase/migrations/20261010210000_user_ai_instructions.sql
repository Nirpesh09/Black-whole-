-- User AI instructions: how the user wants the AI to behave, remembered forever.
create table if not exists public.user_ai_instructions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  instructions text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.user_ai_instructions enable row level security;

-- Users can only read/write their own instructions.
drop policy if exists "Users manage own AI instructions" on public.user_ai_instructions;
create policy "Users manage own AI instructions"
  on public.user_ai_instructions for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
