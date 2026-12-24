-- Mobile #4041 and web #5135. Skip any request edited, reopened or
-- commented on since review. The usual status-change triggers handle notices.
UPDATE public.feature_requests AS request
SET status = 'shipped', status_note = NULL, updated_at = now()
FROM (VALUES
  -- Swipe to reply
  ('69280af5-8d55-4979-94c5-7f43713552a4'::uuid, '2026-12-02T15:42:02.982955Z'::timestamptz),
  -- Public chat drafts after switching profiles
  ('7853cb4b-4b6f-46cf-9c5d-3f09e644b931'::uuid, '2026-12-02T13:36:54.209139Z'::timestamptz),
  -- Rabby reconnect
  ('74d76871-51e6-4af1-8c69-b54e0474e437'::uuid, '2026-11-30T23:29:59.292789Z'::timestamptz)
) AS reviewed(id, updated_at)
WHERE request.id = reviewed.id
  AND request.status = 'open'
  AND request.updated_at = reviewed.updated_at
  AND request.status_note IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.feature_request_comments AS comment
    WHERE comment.feature_request_id = request.id
      AND comment.created_at > '2026-12-03T18:26:59Z'::timestamptz
  );
