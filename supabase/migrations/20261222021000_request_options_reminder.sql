-- Requests 4be84fc8: when @assistant posts options on a request and nobody
-- answers for a day, remind its poster once. The reminder is an ordinary
-- "comment on your request" bell row, so every client already opens it.
-- The rule matches src/lib/request-options.ts: the options count as answered
-- as soon as anyone other than the assistant replies after them.

CREATE OR REPLACE FUNCTION public.remind_request_options()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_assistant constant text := '0xea0fe14398b96f3ae97f222a6cf0f933c1ccf61c';
  v_text constant text := 'Waiting for your pick: choose one of the options on your request.';
  v_sent integer;
BEGIN
  INSERT INTO public.custom_notifications (
    recipient_address, actor_address, actor_username, type, content,
    reference_id, reference_title, reference_comment_id
  )
  SELECT lower(fr.author_wallet_address), v_assistant, 'assistant', 'feature_request_comment', v_text,
         fr.id::text, fr.title, offered.id::text
  FROM public.feature_requests fr
  CROSS JOIN LATERAL (
    SELECT c.id, c.created_at
    FROM public.feature_request_comments c
    WHERE c.feature_request_id = fr.id
      AND lower(c.wallet_address) = v_assistant
      AND c.content ~ '(^|[\s(])A\s?[).:]\s'
      AND c.content ~ '(^|[\s(])B\s?[).:]\s'
    ORDER BY c.created_at DESC
    LIMIT 1
  ) offered
  WHERE fr.status NOT IN ('completed', 'shipped', 'declined')
    AND lower(fr.author_wallet_address) <> v_assistant
    -- A day old, but not a backlog from weeks ago.
    AND offered.created_at < now() - interval '1 day'
    AND offered.created_at > now() - interval '14 days'
    AND NOT EXISTS (
      SELECT 1 FROM public.feature_request_comments r
      WHERE r.feature_request_id = fr.id
        AND lower(r.wallet_address) <> v_assistant
        AND r.created_at > offered.created_at
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.custom_notifications n
      WHERE n.type = 'feature_request_comment'
        AND n.reference_comment_id = offered.id::text
        AND n.content = v_text
    );
  GET DIAGNOSTICS v_sent = ROW_COUNT;
  RETURN v_sent;
END;
$$;

REVOKE ALL ON FUNCTION public.remind_request_options() FROM PUBLIC, anon, authenticated;

DO $schedule$ BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'request-options-reminder') THEN
    PERFORM cron.unschedule('request-options-reminder');
  END IF;
  PERFORM cron.schedule('request-options-reminder', '23 * * * *', 'SELECT public.remind_request_options()');
END $schedule$;
