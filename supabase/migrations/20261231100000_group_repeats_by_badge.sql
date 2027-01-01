-- Group chats: how often the same message may be sent, by badge.
CREATE OR REPLACE FUNCTION public.community_chat_automod()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w      text;
  rnk    text;
  cfg    jsonb;
  hit    text;
  recent integer;
  norm   text;
BEGIN
  -- The bots and the moderation RPCs write here as the service role or with
  -- the privileged flag; they are not members and are not filtered.
  IF public.community_privileged()
     OR coalesce(current_setting('role', true), '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' AND NEW.message_type IN ('buy_alert', 'admin_response', 'system') THEN
    RAISE EXCEPTION 'message_type_reserved' USING ERRCODE = '42501';
  END IF;

  -- Only the author's own text changes are filtered on UPDATE (reactions,
  -- pins and the rest never touch content).
  IF TG_OP = 'UPDATE' AND NEW.content IS NOT DISTINCT FROM OLD.content THEN
    RETURN NEW;
  END IF;

  w := lower(coalesce(public.get_request_wallet_address(), ''));
  rnk := coalesce(public.community_role_of(NEW.community_id, w), 'member');
  IF rnk IN ('owner', 'admin') THEN
    RETURN NEW;
  END IF;

  SELECT public.community_automod_resolve(automod) INTO cfg
    FROM public.community_bot_settings WHERE community_id = NEW.community_id;
  IF cfg IS NULL OR (cfg ->> 'enabled')::boolean IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  hit := public.community_automod_banned(NEW.content, cfg -> 'banned_words');
  IF hit IS NOT NULL THEN
    RAISE EXCEPTION 'automod_banned_word' USING ERRCODE = '42501';
  END IF;

  IF (cfg ->> 'block_links')::boolean AND public.community_automod_has_link(NEW.content) THEN
    RAISE EXCEPTION 'automod_links' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF (cfg ->> 'flood_enabled')::boolean THEN
      SELECT count(*) INTO recent
        FROM public.community_chat_messages
       WHERE community_id = NEW.community_id
         AND wallet_address = w
         AND created_at > now() - make_interval(secs => (cfg ->> 'flood_seconds')::int);
      IF recent >= (cfg ->> 'flood_max')::int THEN
        RAISE EXCEPTION 'automod_flood:%', (cfg ->> 'flood_seconds')::int USING ERRCODE = '53400';
      END IF;
    END IF;

    norm := btrim(public.community_automod_words(NEW.content));
    IF (cfg ->> 'block_repeats')::boolean AND char_length(norm) >= 3 THEN
      -- The same words twice are fine, a third time is stopped. A Crocodile
      -- badge (1M) or higher gets four. The balance is the account's own row,
      -- never the number sent with the message.
      SELECT count(*) INTO recent FROM (
        SELECT content FROM public.community_chat_messages
         WHERE community_id = NEW.community_id
           AND wallet_address = w
           AND created_at > now() - interval '10 minutes'
         ORDER BY created_at DESC
         LIMIT 8
      ) latest
      WHERE btrim(public.community_automod_words(latest.content)) = norm;
      IF recent >= (CASE WHEN EXISTS (
        SELECT 1 FROM public.new_members m WHERE m.wallet_address = w AND m.badge_balance >= 1000000
      ) THEN 4 ELSE 2 END) THEN
        RAISE EXCEPTION 'automod_repeat' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
