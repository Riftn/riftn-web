-- The app records a stage as an ADTS AAC stream and uploads it as audio/aac.
-- The bucket's list of accepted types never had it, so storage answered 415
-- to every recording a phone sent and no stage hosted from the app was kept.
-- finalize-stage-recording writes its joined copy as audio/aac as well.
UPDATE storage.buckets
SET allowed_mime_types = array_append(allowed_mime_types, 'audio/aac')
WHERE id = 'stage-recordings'
  AND allowed_mime_types IS NOT NULL
  AND NOT ('audio/aac' = ANY (allowed_mime_types));
