-- ============================================================
-- Email verification codes for signup/login two-step check
-- 1. email_verifications: 6-digit codes, stored hashed,
--    service-role only (no client policies on purpose).
-- 2. profiles.email_verified_at: NULL until the user confirms
--    the code; existing users are backfilled as verified.
-- ============================================================

create table if not exists public.email_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  email text not null,
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists email_verifications_email_idx
  on public.email_verifications (email, created_at desc);

alter table public.email_verifications enable row level security;
-- Intentionally no RLS policies: only the service role (server
-- functions) reads or writes this table, so no client can query
-- codes, attempts or the verification state of an address.

alter table public.profiles
  add column if not exists email_verified_at timestamptz;

-- Existing users count as verified; the two-step check only gates
-- accounts created after this migration.
update public.profiles
   set email_verified_at = now()
 where email_verified_at is null;
