-- Badge branding (2026-11-10): the owner badge still says "Warp Owner /
-- The founder and owner of Warp AI" from the original seed. Rename it to
-- Black Whole. Run in the Supabase dashboard SQL editor (Lovable deploys
-- code only — it never runs migrations).
UPDATE public.badges
SET name = 'Black Whole Owner',
    description = 'The founder and owner of Black Whole.'
WHERE key = 'warp_owner';
