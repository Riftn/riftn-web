CREATE OR REPLACE FUNCTION public.track_post_link_copy(p_token_id bigint, p_actor text, p_wallet text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $copy$
DECLARE
  actor text := lower(btrim(p_actor));
  claimed text := nullif(lower(btrim(p_wallet)), '');
BEGIN
  IF claimed IS NOT NULL THEN
    IF claimed IS DISTINCT FROM public.get_signed_request_wallet_address()
       OR actor IS DISTINCT FROM claimed THEN
      RAISE EXCEPTION 'Verified wallet required' USING ERRCODE = '42501';
    END IF;
  ELSIF actor IS NULL OR actor !~ '^(web|device):[a-z0-9._:-]{1,128}$' THEN
    RAISE EXCEPTION 'Invalid anonymous actor' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.post_link_copies (token_id, actor_id, wallet_address)
    VALUES (p_token_id, actor, claimed)
    ON CONFLICT (token_id, actor_id) DO NOTHING;
END
$copy$;
