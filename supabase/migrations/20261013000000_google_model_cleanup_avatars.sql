-- One-time cleanup of stored Google model lists + public avatars bucket.
--
-- Google's ListModels returns TTS, image, music, robotics and embedding
-- families too; a Black Whole build can only run generateContent chat
-- models. Existing rows are pruned here and refresh fully (re-ranked,
-- preview models last) the next time the user hits "Sync" in the provider
-- popup or reconnects a key.
UPDATE user_provider_connections
SET available_models = COALESCE((
  SELECT jsonb_agg(m ORDER BY m)
  FROM jsonb_array_elements_text(available_models) AS m
  WHERE m !~ '(-tts|-transcribe|-realtime|-image|image-|nano-banana|lyria|^imagen|^veo|robotics|computer-use|antigravity|embedding|learnlm|-aqa|^aqa)'
), '[]'::jsonb)
WHERE provider = 'google' AND available_models IS NOT NULL;

-- Public avatars bucket for profile pictures and banners (upload path is
-- auth-only, viewing is public like the screenshots bucket).
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Avatars are public to view" ON storage.objects;
CREATE POLICY "Avatars are public to view"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Users upload their own avatars" ON storage.objects;
CREATE POLICY "Users upload their own avatars"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND owner = auth.uid()::text);
