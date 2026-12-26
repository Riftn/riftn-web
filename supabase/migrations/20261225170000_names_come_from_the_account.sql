-- A name on a chat line, comment, stage seat or debate is the account's own.
--
-- These rows keep a copy of the writer's username, display name, picture and
-- badge so a list can be drawn without a lookup per line. The copy used to be
-- whatever the browser sent. It now comes from new_members, which only
-- register-new-member writes, from the account itself, each time someone opens
-- the site or the app. Both clients keep working unchanged.
--
--   * username and display name: always the account's.
--   * picture: a file from the writer's own uploads is kept as sent, so a new
--     picture shows at once; anything else becomes the account's picture.
--   * badge: never higher than the account's. An account that hides its
--     balance has none on the list, so its lines no longer carry the number.
--   * not on the list yet (first seconds after signing up): a username that
--     nobody else has is kept, the rest stays empty.
--
-- Rows written by server functions (the group assistant, buy alerts, restored
-- seats) are left as they are.

CREATE INDEX IF NOT EXISTS new_members_username_lower_idx ON public.new_members (lower(username));

-- Arguments: wallet column, username column, display name column, picture
-- column, badge column ('' where the table has none), and 'server too' for a
-- table that is only written by a server function on a person's behalf.
CREATE OR REPLACE FUNCTION public.stamp_account_name()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  sent      jsonb := to_jsonb(NEW);
  before    jsonb;
  wallet    text := lower(sent ->> TG_ARGV[0]);
  member    record;
  known     boolean;
  picture   text;
  own_file  boolean;
  stamped   jsonb := '{}'::jsonb;
  server_too constant boolean := TG_NARGS > 5;
BEGIN
  IF NOT server_too
     AND coalesce(current_setting('role', true), '') NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  -- A reaction, a seat change or an edited text: the name was not touched.
  IF TG_OP = 'UPDATE' THEN
    before := to_jsonb(OLD);
    IF NOT EXISTS (
      SELECT 1 FROM unnest(ARRAY[TG_ARGV[0], TG_ARGV[1], TG_ARGV[2], TG_ARGV[3], TG_ARGV[4]]) AS c(col)
      WHERE c.col <> '' AND (sent ->> c.col) IS DISTINCT FROM (before ->> c.col)
    ) THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT m.username, m.display_name, m.avatar_url, m.badge_balance
    INTO member
    FROM public.new_members m
   WHERE m.wallet_address = wallet;
  known := FOUND;

  IF known THEN
    stamped := jsonb_build_object(TG_ARGV[1], left(member.username, 64));
  ELSIF EXISTS (
    SELECT 1 FROM public.new_members m
     WHERE lower(m.username) = lower(ltrim(btrim(sent ->> TG_ARGV[1]), '@'))
  ) THEN
    stamped := jsonb_build_object(TG_ARGV[1], NULL);
  END IF;

  IF TG_ARGV[2] <> '' THEN
    stamped := stamped || jsonb_build_object(TG_ARGV[2], CASE WHEN known THEN member.display_name END);
  END IF;

  IF TG_ARGV[3] <> '' THEN
    picture := sent ->> TG_ARGV[3];
    own_file := wallet ~ '^0x[0-9a-f]{40}$' AND picture ~* (
      '^(https://dehubcdn\.ams3\.(cdn\.)?digitaloceanspaces\.com/)?(statics/)?avatars/'
      || wallet || '(-[0-9a-f]+)?\.[a-z0-9-]+(\?ts=[0-9]+)?$');
    IF own_file IS NOT TRUE THEN
      stamped := stamped || jsonb_build_object(TG_ARGV[3],
        CASE WHEN known AND NOT server_too THEN member.avatar_url END);
    END IF;
  END IF;

  IF TG_ARGV[4] <> '' THEN
    stamped := stamped || jsonb_build_object(TG_ARGV[4], CASE
      WHEN NOT known OR member.badge_balance IS NULL OR (sent ->> TG_ARGV[4]) IS NULL THEN NULL
      ELSE least((sent ->> TG_ARGV[4])::numeric, member.badge_balance)
    END);
  END IF;

  RETURN jsonb_populate_record(NEW, stamped);
END;
$function$;

REVOKE ALL ON FUNCTION public.stamp_account_name() FROM PUBLIC, anon, authenticated;

DO $do$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT * FROM (VALUES
      -- table, trigger, wallet, username, display name, picture, badge, only when
      ('community_chat_messages', 'zz_account_name', 'wallet_address', 'username', 'display_name', 'avatar_url', 'badge_balance', NULL),
      ('event_chat_messages',     'zz_account_name', 'wallet_address', 'username', 'display_name', 'avatar_url', 'badge_balance', NULL),
      ('stage_chat_messages',     'zz_account_name', 'wallet_address', 'username', 'display_name', 'avatar_url', 'badge_balance', NULL),
      ('tv_chat_messages',        'zz_account_name', 'wallet_address', 'username', 'display_name', 'avatar_url', 'badge_balance', NULL),
      ('feature_requests',        'zz_account_name', 'author_wallet_address', 'author_username', '', 'author_avatar', '', NULL),
      ('feature_request_comments','zz_account_name', 'wallet_address', 'username', '', 'avatar', '', NULL),
      ('governance_proposals',    'zz_account_name', 'author_wallet_address', 'author_username', '', 'author_avatar', '', NULL),
      ('governance_comments',     'zz_account_name', 'wallet_address', 'username', '', 'avatar', '', NULL),
      ('audio_spaces',            'zz_account_name', 'host_wallet_address', 'host_username', '', 'host_avatar', '', NULL),
      ('space_participants',      'zz_account_name', 'wallet_address', 'username', '', 'avatar', '', NULL),
      ('raise_hand_requests',     'zz_account_name', 'wallet_address', 'username', '', 'avatar', '', NULL),
      ('community_events',        'zz_account_name', 'creator_wallet_address', 'creator_username', '', 'creator_avatar', '', NULL),
      ('stories',                 'zz_account_name', 'wallet_address', 'username', '', 'avatar', '', NULL),
      ('story_comments',          'zz_account_name', 'wallet_address', 'username', '', 'avatar', '', NULL),
      ('user_testimonials',       'zz_account_name', 'wallet_address', 'username', '', '', '', NULL),
      ('live_costreams',          'zz_account_name', 'host_wallet', 'host_username', '', '', '', NULL),
      ('live_costream_guests',    'zz_account_name', 'wallet', 'username', '', '', '', NULL),
      ('live_costream_queue',     'zz_account_name', 'wallet', 'username', '', '', '', NULL),
      ('debates',                 'zz_account_name', 'creator_wallet', 'creator_username', '', 'creator_avatar', '', NULL),
      ('debate_volunteers',       'zz_account_name', 'wallet', 'username', '', 'avatar', '', NULL),
      ('debate_matches',          'zz_account_name_a', 'a_wallet', 'a_username', '', 'a_avatar', '', NULL),
      ('debate_matches',          'zz_account_name_b', 'b_wallet', 'b_username', '', 'b_avatar', '', NULL),
      ('user_characters',         'zz_account_name', 'creator_wallet_address', 'creator_username', '', '', '', NULL),
      ('user_skills',             'zz_account_name', 'creator_wallet_address', 'creator_username', '', '', '', NULL),
      ('custom_notifications',    'zz_account_name', 'actor_address', 'actor_username', '', 'actor_avatar', '',
        $w$NEW.type IN ('feature_request_mention', 'debate_challenge')$w$)
    ) AS v(tbl, trg, wallet_col, name_col, display_col, picture_col, badge_col, only_when)
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t.trg, t.tbl);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE INSERT OR UPDATE OF %s ON public.%I FOR EACH ROW %s EXECUTE FUNCTION public.stamp_account_name(%L, %L, %L, %L, %L)',
      t.trg,
      (SELECT string_agg(quote_ident(c.col), ', ')
         FROM unnest(ARRAY[t.wallet_col, t.name_col, t.display_col, t.picture_col, t.badge_col]) AS c(col)
        WHERE c.col <> ''),
      t.tbl, CASE WHEN t.only_when IS NULL THEN '' ELSE 'WHEN (' || t.only_when || ')' END,
      t.wallet_col, t.name_col, t.display_col, t.picture_col, t.badge_col);
  END LOOP;
END $do$;

-- The community map is written by map-presence, with the name the caller sent.
DROP TRIGGER IF EXISTS zz_account_name ON public.arcade_map_presence;
CREATE TRIGGER zz_account_name BEFORE INSERT OR UPDATE ON public.arcade_map_presence
FOR EACH ROW EXECUTE FUNCTION public.stamp_account_name('wallet_address', 'username', '', 'avatar_url', '', 'server too');
