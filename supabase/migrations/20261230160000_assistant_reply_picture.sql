-- Lets the server attach a picture to @assistant's own reply on a private
-- request. Answers only for a reply that names a picture, written by
-- @assistant in the last half hour, and never returns its words or request.
CREATE OR REPLACE FUNCTION public.assistant_reply_picture(p_comment uuid)
RETURNS TABLE (wallet_address text, media_url text, media_type text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT c.wallet_address::text, c.media_url::text, c.media_type::text, c.created_at
  FROM public.feature_request_comments c
  WHERE c.id = p_comment
    AND lower(c.wallet_address) = '0xea0fe14398b96f3ae97f222a6cf0f933c1ccf61c'
    AND c.media_type = 'image'
    AND c.created_at > now() - interval '30 minutes';
$$;
REVOKE ALL ON FUNCTION public.assistant_reply_picture(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assistant_reply_picture(uuid) TO anon, authenticated;
