-- A reaction on a chat message belongs to the person who gave it.
--
-- Stage, TV and community chat saved whatever list a browser sent back. Anyone
-- could add other people's reactions to a message or wipe them, and a list in
-- an unexpected shape stopped the chat from opening for everybody in it. A
-- browser could also pick a message's time, so one line dated next year stayed
-- at the bottom of the chat for good.
--
-- A new message now starts without reactions and with the server's time. A
-- change adds or removes only the sender's own reaction, the rest stays as it
-- was saved. That also heals two people reacting at the same moment, where the
-- slower one used to overwrite the faster one.
--
-- Safe to run twice.

CREATE OR REPLACE FUNCTION public.keep_others_reactions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  me     text := nullif(public.get_request_wallet_address(), '');
  saved  jsonb;
  sent   jsonb;
  merged jsonb;
BEGIN
  -- Bots and server functions write their own rows.
  IF coalesce(current_setting('role', true), '') NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.reactions := '{}'::jsonb;
    NEW.created_at := now();
    RETURN NEW;
  END IF;

  NEW.created_at := OLD.created_at;
  IF NEW.reactions IS NOT DISTINCT FROM OLD.reactions THEN
    RETURN NEW;
  END IF;

  saved := CASE WHEN jsonb_typeof(OLD.reactions) = 'object' THEN OLD.reactions ELSE '{}'::jsonb END;
  sent  := CASE WHEN jsonb_typeof(NEW.reactions) = 'object' THEN NEW.reactions ELSE '{}'::jsonb END;

  SELECT coalesce(jsonb_object_agg(list.emoji, list.people), '{}'::jsonb)
    INTO merged
    FROM (
      SELECT k.emoji, (
        SELECT jsonb_agg(p.person ORDER BY p.place, p.person)
          FROM (
            -- Everybody else, as saved.
            SELECT lower(s.who) AS person, min(s.place) AS place
              FROM jsonb_array_elements_text(
                     CASE WHEN jsonb_typeof(saved -> k.emoji) = 'array' THEN saved -> k.emoji ELSE '[]'::jsonb END
                   ) WITH ORDINALITY AS s(who, place)
             WHERE lower(s.who) IS DISTINCT FROM me
             GROUP BY 1
            UNION ALL
            -- The sender, if they put themselves in this list.
            SELECT me, 1000000
             WHERE me IS NOT NULL AND EXISTS (
               SELECT 1
                 FROM jsonb_array_elements_text(
                        CASE WHEN jsonb_typeof(sent -> k.emoji) = 'array' THEN sent -> k.emoji ELSE '[]'::jsonb END
                      ) AS t(who)
                WHERE lower(t.who) = me)
          ) p
      ) AS people
        FROM (SELECT jsonb_object_keys(saved) AS emoji
              UNION
              SELECT jsonb_object_keys(sent)) k
       WHERE char_length(k.emoji) BETWEEN 1 AND 32
    ) list
   WHERE list.people IS NOT NULL;

  IF me IS NOT NULL AND (SELECT count(*) FROM jsonb_each(merged) AS e WHERE e.value ? me) > 40 THEN
    RAISE EXCEPTION 'too_many_reactions' USING ERRCODE = '54000';
  END IF;

  NEW.reactions := merged;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.keep_others_reactions() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['stage_chat_messages', 'tv_chat_messages', 'community_chat_messages', 'event_chat_messages'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('DROP TRIGGER IF EXISTS zz_own_reactions ON public.%I', t);
    EXECUTE format(
      'CREATE TRIGGER zz_own_reactions BEFORE INSERT OR UPDATE OF reactions, created_at ON public.%I '
      'FOR EACH ROW EXECUTE FUNCTION public.keep_others_reactions()', t);
  END LOOP;
END $$;

-- Shop pictures are a list of addresses. Any other shape stopped the shop page
-- from opening for everyone who scrolled past that item.
CREATE OR REPLACE FUNCTION public.store_listing_images_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF coalesce(current_setting('role', true), '') NOT IN ('anon', 'authenticated') OR NEW.images IS NULL THEN
    RETURN NEW;
  END IF;
  IF jsonb_typeof(NEW.images) <> 'array' THEN
    RAISE EXCEPTION 'images_must_be_a_list' USING ERRCODE = '22023';
  END IF;
  IF jsonb_path_exists(NEW.images, '$[*] ? (@.type() != "string")') THEN
    RAISE EXCEPTION 'images_must_be_a_list' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.store_listing_images_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_store_listing_images ON public.store_listings;
CREATE TRIGGER zz_store_listing_images
  BEFORE INSERT OR UPDATE OF images ON public.store_listings
  FOR EACH ROW EXECUTE FUNCTION public.store_listing_images_guard();
