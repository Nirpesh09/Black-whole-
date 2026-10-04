-- Durable storage for Superagent screenshots.
--
-- take_screenshot first serves the image straight from the user's warm browser
-- machine (E2B) so it works instantly; it then tries to copy the PNG into this
-- bucket so old chat screenshots keep working after the machine expires.
-- Until this migration runs, the tool silently keeps the temporary URL.

INSERT INTO storage.buckets (id, name, public)
VALUES ('screenshots', 'screenshots', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Screenshots are public to view" ON storage.objects;
CREATE POLICY "Screenshots are public to view"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'screenshots');

DROP POLICY IF EXISTS "Users upload their own screenshots" ON storage.objects;
CREATE POLICY "Users upload their own screenshots"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'screenshots' AND owner = auth.uid()::text);
