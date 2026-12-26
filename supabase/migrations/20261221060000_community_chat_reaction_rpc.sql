-- Community chat reactions were written by sending the whole reactions map
-- back from the client. Two people voting at the same moment overwrote each
-- other, so a single-choice ballot could lose votes. This changes only the
-- caller's own entry, under a row lock, and can move a single-choice vote off
-- the other options in the same write.
CREATE OR REPLACE FUNCTION public.set_community_chat_reaction(
  p_message uuid,
  p_emoji text,
  p_add boolean,
  p_clear text[] DEFAULT '{}'
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  wallet text := nullif(public.get_signed_request_wallet_address(), '');
  community uuid;
  reactions_map jsonb;
  members jsonb;
  key text;
BEGIN
  IF wallet IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_emoji IS NULL OR length(p_emoji) NOT BETWEEN 1 AND 64 OR p_add IS NULL
     OR coalesce(array_length(p_clear, 1), 0) > 6 THEN
    RAISE EXCEPTION 'invalid_reaction' USING ERRCODE = '22023';
  END IF;
  SELECT community_id, coalesce(reactions, '{}'::jsonb) INTO community, reactions_map
    FROM public.community_chat_messages WHERE id = p_message FOR UPDATE;
  IF community IS NULL THEN
    RAISE EXCEPTION 'message_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT public.community_is_active_member(community, wallet) THEN
    RAISE EXCEPTION 'only_members_can_react' USING ERRCODE = '42501';
  END IF;

  IF p_add THEN
    FOREACH key IN ARRAY coalesce(p_clear, '{}') LOOP
      CONTINUE WHEN key IS NULL OR key = p_emoji OR NOT reactions_map ? key;
      members := (reactions_map -> key) - wallet;
      reactions_map := CASE WHEN members = '[]'::jsonb THEN reactions_map - key
        ELSE jsonb_set(reactions_map, ARRAY[key], members) END;
    END LOOP;
  END IF;

  members := coalesce(reactions_map -> p_emoji, '[]'::jsonb) - wallet;
  IF p_add THEN members := members || jsonb_build_array(wallet); END IF;
  reactions_map := CASE WHEN members = '[]'::jsonb THEN reactions_map - p_emoji
    ELSE jsonb_set(reactions_map, ARRAY[p_emoji], members) END;

  UPDATE public.community_chat_messages SET reactions = reactions_map WHERE id = p_message;
  RETURN reactions_map;
END;
$$;
REVOKE ALL ON FUNCTION public.set_community_chat_reaction(uuid, text, boolean, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_community_chat_reaction(uuid, text, boolean, text[]) TO anon, authenticated;
