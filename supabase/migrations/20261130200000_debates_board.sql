-- Debates board (riftn.com/debates)
-- ==================================
-- A debate is a topic with two sides. People put their face on the side they
-- will argue (or offer to moderate), and anyone can challenge someone on the
-- other side. When the challenge is accepted a Stage is scheduled with the
-- person who accepted as host and the challenger (and a volunteer moderator,
-- when the debate wants one) already seated as speakers, so they walk straight
-- onto the mic when they open it. Audience votes on who won are optional per
-- debate, as are a moderator and a time limit.
--
-- Every table is read-only to clients; every write goes through the
-- SECURITY DEFINER functions below, which take the caller from the signed
-- wallet header (get_signed_request_wallet_address), never from an argument.

CREATE TABLE IF NOT EXISTS public.debates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 4 AND 140),
  side_a text NOT NULL CHECK (char_length(btrim(side_a)) BETWEEN 1 AND 80),
  side_b text NOT NULL CHECK (char_length(btrim(side_b)) BETWEEN 1 AND 80),
  creator_wallet text NOT NULL,
  creator_username text,
  creator_avatar text,
  moderator boolean NOT NULL DEFAULT false,
  time_limit_minutes integer CHECK (time_limit_minutes IS NULL OR time_limit_minutes IN (5, 10, 15, 20, 30, 45, 60)),
  audience_votes boolean NOT NULL DEFAULT true,
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  active_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_debates_active ON public.debates (active_at DESC) WHERE NOT hidden;

CREATE TABLE IF NOT EXISTS public.debate_volunteers (
  debate_id uuid NOT NULL REFERENCES public.debates(id) ON DELETE CASCADE,
  wallet text NOT NULL,
  username text,
  avatar text,
  side text NOT NULL CHECK (side IN ('a', 'b', 'mod')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (debate_id, wallet)
);

CREATE TABLE IF NOT EXISTS public.debate_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  debate_id uuid NOT NULL REFERENCES public.debates(id) ON DELETE CASCADE,
  a_wallet text NOT NULL,
  a_username text,
  a_avatar text,
  b_wallet text NOT NULL,
  b_username text,
  b_avatar text,
  mod_wallet text,
  mod_username text,
  mod_avatar text,
  challenger_wallet text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  space_id uuid,
  starts_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_debate_matches_debate ON public.debate_matches (debate_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_debate_matches_a ON public.debate_matches (a_wallet) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_debate_matches_b ON public.debate_matches (b_wallet) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.debate_votes (
  match_id uuid NOT NULL REFERENCES public.debate_matches(id) ON DELETE CASCADE,
  wallet text NOT NULL,
  side text NOT NULL CHECK (side IN ('a', 'b')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, wallet)
);

ALTER TABLE public.debates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debate_volunteers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debate_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debate_votes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.debates, public.debate_volunteers, public.debate_matches, public.debate_votes FROM anon, authenticated;
GRANT SELECT ON public.debates, public.debate_volunteers, public.debate_matches, public.debate_votes TO anon, authenticated;

DROP POLICY IF EXISTS debates_read ON public.debates;
CREATE POLICY debates_read ON public.debates FOR SELECT TO anon, authenticated USING (NOT hidden);
DROP POLICY IF EXISTS debate_volunteers_read ON public.debate_volunteers;
CREATE POLICY debate_volunteers_read ON public.debate_volunteers FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS debate_matches_read ON public.debate_matches;
CREATE POLICY debate_matches_read ON public.debate_matches FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS debate_votes_read ON public.debate_votes;
CREATE POLICY debate_votes_read ON public.debate_votes FOR SELECT TO anon, authenticated USING (true);

-- The signed caller, or an error.
CREATE OR REPLACE FUNCTION public.debate_caller()
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE w text := lower(nullif(public.get_signed_request_wallet_address(), ''));
BEGIN
  IF w IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  RETURN w;
END $$;
REVOKE ALL ON FUNCTION public.debate_caller() FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.debate_create(
  p_title text, p_side_a text, p_side_b text,
  p_moderator boolean DEFAULT false, p_time_limit integer DEFAULT NULL, p_votes boolean DEFAULT true,
  p_my_side text DEFAULT NULL, p_username text DEFAULT NULL, p_avatar text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  w text := public.debate_caller();
  new_id uuid;
BEGIN
  IF (SELECT count(*) FROM public.debates d WHERE d.creator_wallet = w AND d.created_at > now() - interval '1 day') >= 10 THEN
    RAISE EXCEPTION 'That is 10 debates today. Try again tomorrow.' USING ERRCODE = '22023';
  END IF;
  IF lower(btrim(p_side_a)) = lower(btrim(p_side_b)) THEN
    RAISE EXCEPTION 'The two sides need to be different' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.debates (title, side_a, side_b, creator_wallet, creator_username, creator_avatar,
    moderator, time_limit_minutes, audience_votes)
  VALUES (btrim(p_title), btrim(p_side_a), btrim(p_side_b), w, left(p_username, 60), left(p_avatar, 500),
    coalesce(p_moderator, false), p_time_limit, coalesce(p_votes, true))
  RETURNING id INTO new_id;
  IF p_my_side IN ('a', 'b') OR (p_my_side = 'mod' AND coalesce(p_moderator, false)) THEN
    INSERT INTO public.debate_volunteers (debate_id, wallet, username, avatar, side)
    VALUES (new_id, w, left(p_username, 60), left(p_avatar, 500), p_my_side);
  END IF;
  RETURN new_id;
END $$;

-- Take a side ('a', 'b', 'mod'), switch, or step off (NULL).
CREATE OR REPLACE FUNCTION public.debate_set_side(
  p_debate_id uuid, p_side text, p_username text DEFAULT NULL, p_avatar text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  w text := public.debate_caller();
  d public.debates%ROWTYPE;
BEGIN
  SELECT * INTO d FROM public.debates WHERE id = p_debate_id AND NOT hidden;
  IF d.id IS NULL THEN RAISE EXCEPTION 'That debate is gone' USING ERRCODE = '22023'; END IF;
  IF p_side IS NULL THEN
    DELETE FROM public.debate_volunteers WHERE debate_id = p_debate_id AND wallet = w;
    RETURN;
  END IF;
  IF p_side NOT IN ('a', 'b', 'mod') THEN RAISE EXCEPTION 'Pick a side' USING ERRCODE = '22023'; END IF;
  IF p_side = 'mod' AND NOT d.moderator THEN
    RAISE EXCEPTION 'This debate has no moderator' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.debate_volunteers (debate_id, wallet, username, avatar, side)
  VALUES (p_debate_id, w, left(p_username, 60), left(p_avatar, 500), p_side)
  ON CONFLICT (debate_id, wallet) DO UPDATE
    SET side = EXCLUDED.side, username = EXCLUDED.username, avatar = EXCLUDED.avatar, created_at = now();
  UPDATE public.debates SET active_at = now() WHERE id = p_debate_id;
END $$;

-- Challenge someone on one side; the caller takes the other side.
CREATE OR REPLACE FUNCTION public.debate_challenge(
  p_debate_id uuid, p_opponent text, p_username text DEFAULT NULL, p_avatar text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  w text := public.debate_caller();
  d public.debates%ROWTYPE;
  opp public.debate_volunteers%ROWTYPE;
  my_side text;
  new_id uuid;
BEGIN
  SELECT * INTO d FROM public.debates WHERE id = p_debate_id AND NOT hidden;
  IF d.id IS NULL THEN RAISE EXCEPTION 'That debate is gone' USING ERRCODE = '22023'; END IF;
  SELECT * INTO opp FROM public.debate_volunteers v
    WHERE v.debate_id = p_debate_id AND v.wallet = lower(p_opponent) AND v.side IN ('a', 'b');
  IF opp.wallet IS NULL THEN RAISE EXCEPTION 'They are no longer on a side' USING ERRCODE = '22023'; END IF;
  IF opp.wallet = w THEN RAISE EXCEPTION 'You cannot challenge yourself' USING ERRCODE = '22023'; END IF;
  IF EXISTS (SELECT 1 FROM public.debate_matches m WHERE m.debate_id = p_debate_id AND m.status = 'pending'
      AND w IN (m.a_wallet, m.b_wallet) AND opp.wallet IN (m.a_wallet, m.b_wallet)) THEN
    RAISE EXCEPTION 'You already challenged them here' USING ERRCODE = '22023';
  END IF;
  IF (SELECT count(*) FROM public.debate_matches m WHERE m.challenger_wallet = w AND m.status = 'pending') >= 20 THEN
    RAISE EXCEPTION 'You have 20 challenges waiting. Wait for some answers first.' USING ERRCODE = '22023';
  END IF;
  my_side := CASE opp.side WHEN 'a' THEN 'b' ELSE 'a' END;
  INSERT INTO public.debate_volunteers (debate_id, wallet, username, avatar, side)
  VALUES (p_debate_id, w, left(p_username, 60), left(p_avatar, 500), my_side)
  ON CONFLICT (debate_id, wallet) DO UPDATE
    SET side = EXCLUDED.side, username = EXCLUDED.username, avatar = EXCLUDED.avatar;
  IF my_side = 'a' THEN
    INSERT INTO public.debate_matches (debate_id, a_wallet, a_username, a_avatar, b_wallet, b_username, b_avatar, challenger_wallet)
    VALUES (p_debate_id, w, left(p_username, 60), left(p_avatar, 500), opp.wallet, opp.username, opp.avatar, w)
    RETURNING id INTO new_id;
  ELSE
    INSERT INTO public.debate_matches (debate_id, a_wallet, a_username, a_avatar, b_wallet, b_username, b_avatar, challenger_wallet)
    VALUES (p_debate_id, opp.wallet, opp.username, opp.avatar, w, left(p_username, 60), left(p_avatar, 500), w)
    RETURNING id INTO new_id;
  END IF;
  UPDATE public.debates SET active_at = now() WHERE id = p_debate_id;
  BEGIN
    INSERT INTO public.custom_notifications (recipient_address, actor_address, actor_username, type, content, reference_id, reference_title)
    VALUES (opp.wallet, w, left(p_username, 60), 'debate_challenge',
      CASE opp.side WHEN 'a' THEN d.side_a ELSE d.side_b END, d.id::text, d.title);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN new_id;
END $$;

-- The challenged person answers. Accepting schedules the Stage (now or at
-- p_starts_at) with the caller as host and the other debater and the
-- moderator seated as speakers. Returns the Stage id (NULL on decline).
CREATE OR REPLACE FUNCTION public.debate_respond(
  p_match_id uuid, p_accept boolean, p_starts_at timestamptz DEFAULT NULL,
  p_username text DEFAULT NULL, p_avatar text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  w text := public.debate_caller();
  m public.debate_matches%ROWTYPE;
  d public.debates%ROWTYPE;
  modv public.debate_volunteers%ROWTYPE;
  starts timestamptz := greatest(coalesce(p_starts_at, now()), now());
  other text;
  other_name text;
  other_avatar text;
  space uuid;
  rules text;
BEGIN
  SELECT * INTO m FROM public.debate_matches WHERE id = p_match_id FOR UPDATE;
  IF m.id IS NULL OR m.status <> 'pending' THEN RAISE EXCEPTION 'That challenge was already answered' USING ERRCODE = '22023'; END IF;
  IF w NOT IN (m.a_wallet, m.b_wallet) OR w = m.challenger_wallet THEN
    RAISE EXCEPTION 'Only the person challenged can answer' USING ERRCODE = '42501';
  END IF;
  IF NOT coalesce(p_accept, false) THEN
    UPDATE public.debate_matches SET status = 'declined', responded_at = now() WHERE id = m.id;
    RETURN NULL;
  END IF;
  IF starts > now() + interval '30 days' THEN
    RAISE EXCEPTION 'Pick a time in the next 30 days' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO d FROM public.debates WHERE id = m.debate_id;
  IF d.moderator THEN
    SELECT * INTO modv FROM public.debate_volunteers v
      WHERE v.debate_id = d.id AND v.side = 'mod' AND v.wallet NOT IN (m.a_wallet, m.b_wallet)
      ORDER BY v.created_at LIMIT 1;
  END IF;
  IF w = m.a_wallet THEN
    other := m.b_wallet; other_name := m.b_username; other_avatar := m.b_avatar;
  ELSE
    other := m.a_wallet; other_name := m.a_username; other_avatar := m.a_avatar;
  END IF;
  rules := d.side_a || ' vs ' || d.side_b
    || CASE WHEN d.time_limit_minutes IS NOT NULL THEN ' · ' || d.time_limit_minutes || ' min' ELSE '' END
    || CASE WHEN modv.wallet IS NOT NULL THEN ' · moderated' ELSE '' END;

  INSERT INTO public.audio_spaces (channel_name, title, description, host_wallet_address, host_username, host_avatar,
    status, scheduled_at, speaker_count, listener_count)
  VALUES (
    'stage_' || floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint || '_' || substr(md5(random()::text), 1, 6),
    left('Debate: ' || d.title, 150), left(rules, 500), w, left(p_username, 60), left(p_avatar, 500),
    'scheduled', starts, 0, 0)
  RETURNING id INTO space;

  INSERT INTO public.space_participants (space_id, wallet_address, username, avatar, role, is_muted)
  VALUES (space, other, other_name, other_avatar, 'speaker', true)
  ON CONFLICT (space_id, wallet_address) DO NOTHING;
  INSERT INTO public.stage_reminders (space_id, wallet_address) VALUES (space, other) ON CONFLICT DO NOTHING;
  IF modv.wallet IS NOT NULL THEN
    INSERT INTO public.space_participants (space_id, wallet_address, username, avatar, role, is_muted)
    VALUES (space, modv.wallet, modv.username, modv.avatar, 'speaker', true)
    ON CONFLICT (space_id, wallet_address) DO NOTHING;
    INSERT INTO public.stage_reminders (space_id, wallet_address) VALUES (space, modv.wallet) ON CONFLICT DO NOTHING;
  END IF;

  UPDATE public.debate_matches SET status = 'accepted', responded_at = now(), space_id = space, starts_at = starts,
    mod_wallet = modv.wallet, mod_username = modv.username, mod_avatar = modv.avatar
  WHERE id = m.id;
  UPDATE public.debates SET active_at = now() WHERE id = d.id;

  BEGIN
    INSERT INTO public.custom_notifications (recipient_address, actor_address, actor_username, type, content, reference_id, reference_title)
    SELECT r, w, left(p_username, 60), 'debate_accepted', starts::text, space::text, d.title
    FROM unnest(ARRAY[other, modv.wallet]) AS r WHERE r IS NOT NULL;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN space;
END $$;

-- The challenger takes a challenge back before it is answered.
CREATE OR REPLACE FUNCTION public.debate_cancel(p_match_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w text := public.debate_caller();
BEGIN
  UPDATE public.debate_matches SET status = 'cancelled', responded_at = now()
  WHERE id = p_match_id AND status = 'pending' AND challenger_wallet = w;
  IF NOT FOUND THEN RAISE EXCEPTION 'That challenge was already answered' USING ERRCODE = '22023'; END IF;
END $$;

-- An audience vote on who won. Debaters and the moderator do not vote.
CREATE OR REPLACE FUNCTION public.debate_vote(p_match_id uuid, p_side text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  w text := public.debate_caller();
  m public.debate_matches%ROWTYPE;
BEGIN
  IF p_side NOT IN ('a', 'b') THEN RAISE EXCEPTION 'Pick a side' USING ERRCODE = '22023'; END IF;
  SELECT * INTO m FROM public.debate_matches WHERE id = p_match_id;
  IF m.id IS NULL OR m.status <> 'accepted' THEN RAISE EXCEPTION 'Votes open once the debate is on' USING ERRCODE = '22023'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.debates d WHERE d.id = m.debate_id AND d.audience_votes) THEN
    RAISE EXCEPTION 'This debate has no audience vote' USING ERRCODE = '22023';
  END IF;
  IF w IN (m.a_wallet, m.b_wallet) OR w = m.mod_wallet THEN
    RAISE EXCEPTION 'The audience votes, not the people on stage' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.debate_votes (match_id, wallet, side) VALUES (p_match_id, w, p_side)
  ON CONFLICT (match_id, wallet) DO UPDATE SET side = EXCLUDED.side, created_at = now();
END $$;

-- The person who started a debate takes it down.
CREATE OR REPLACE FUNCTION public.debate_remove(p_debate_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w text := public.debate_caller();
BEGIN
  UPDATE public.debates SET hidden = true WHERE id = p_debate_id AND creator_wallet = w;
  IF NOT FOUND THEN RAISE EXCEPTION 'Only the person who started it can remove it' USING ERRCODE = '42501'; END IF;
END $$;

REVOKE ALL ON FUNCTION public.debate_create(text, text, text, boolean, integer, boolean, text, text, text),
  public.debate_set_side(uuid, text, text, text),
  public.debate_challenge(uuid, text, text, text),
  public.debate_respond(uuid, boolean, timestamptz, text, text),
  public.debate_cancel(uuid),
  public.debate_vote(uuid, text),
  public.debate_remove(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.debate_create(text, text, text, boolean, integer, boolean, text, text, text),
  public.debate_set_side(uuid, text, text, text),
  public.debate_challenge(uuid, text, text, text),
  public.debate_respond(uuid, boolean, timestamptz, text, text),
  public.debate_cancel(uuid),
  public.debate_vote(uuid, text),
  public.debate_remove(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.debate_caller() TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
