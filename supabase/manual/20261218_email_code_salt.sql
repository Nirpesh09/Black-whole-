-- Black Whole: salted email verification codes (18 Dec 2026)
-- Run once in your Supabase project: SQL Editor -> New query -> paste -> Run.
-- Safe to run again. Adds one empty column; deletes nothing.
alter table public.email_verifications
  add column if not exists code_salt text;

-- Make the API notice the new column straight away.
notify pgrst, 'reload schema';
