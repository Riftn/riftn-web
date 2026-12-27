-- Media buckets: files stay public, the folder listing does not.
--
-- Same change 20261116130000 made for the clip and dub buckets. These are
-- public buckets, so a file is served from its public URL with no policy
-- involved, and the SELECT policies below only let the folders be walked.
--
-- No client lists these buckets, and every upload to them is a plain insert
-- (never an upsert), which needs no SELECT. Edge functions use the service key.

DROP POLICY IF EXISTS "Public can view chat media" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can read ai media" ON storage.objects;
DROP POLICY IF EXISTS "Community media is publicly accessible" ON storage.objects;
