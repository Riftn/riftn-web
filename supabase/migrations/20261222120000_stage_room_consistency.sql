-- Stage rooms: three things the clients could not keep right on their own.
--
-- 1. Counts. listener_count / speaker_count were only ever recomputed when a
--    client asked (recount_space), so a seat released on the way out of a
--    closing tab or a killed app left the room counting a person who had gone.
--    The seat rows are the truth; recount whenever one changes.
-- 2. Deleted chat messages. Realtime filters a DELETE on the old row, and the
--    default replica identity carries only the primary key, so a filtered
--    subscription (space_id=eq.<id>) never saw one. A message the host removed
--    stayed on everyone else's screen.
-- 3. Reactions. Each client read the whole reactions object, changed it and
--    wrote it back, so two people reacting in the same moment lost one.
--
-- Safe to run twice.

-- ── 1. Counts follow the seats ───────────────────────────────────────────────

-- Only writes when a figure actually moves. Every stage update is broadcast to
-- the stage lists, and the clients still ask for a recount of their own after
-- each seat change; without this guard that second ask would be a second
-- broadcast carrying nothing new.
CREATE OR REPLACE FUNCTION public.recount_space(p_space_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.audio_spaces s
  SET listener_count = c.listeners, speaker_count = c.speakers
  FROM (
    SELECT
      count(*) FILTER (WHERE p.role = 'listener') AS listeners,
      count(*) FILTER (WHERE p.role IN ('host', 'speaker')) AS speakers
    FROM public.space_participants p
    WHERE p.space_id = p_space_id AND p.left_at IS NULL
  ) c
  WHERE s.id = p_space_id
    AND (s.listener_count IS DISTINCT FROM c.listeners OR s.speaker_count IS DISTINCT FROM c.speakers);
$$;
REVOKE ALL ON FUNCTION public.recount_space(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.recount_space(uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.recount_space_on_seat_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.recount_space(NEW.space_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_space_participants_recount ON public.space_participants;
CREATE TRIGGER tr_space_participants_recount
  AFTER INSERT OR UPDATE OF left_at, role ON public.space_participants
  FOR EACH ROW
  EXECUTE FUNCTION public.recount_space_on_seat_change();

-- ── 2. Deletes reach filtered subscriptions ──────────────────────────────────

ALTER TABLE public.stage_chat_messages REPLICA IDENTITY FULL;

-- ── 3. One reaction at a time, decided in the database ───────────────────────

CREATE OR REPLACE FUNCTION public.set_stage_chat_reaction(
  p_message_id uuid,
  p_emoji text,
  p_on boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_wallet text := nullif(public.get_request_wallet_address(), '');
  v_result jsonb;
BEGIN
  IF v_wallet IS NULL THEN
    RAISE EXCEPTION 'Sign in to react' USING ERRCODE = '42501';
  END IF;
  IF p_emoji IS NULL OR length(p_emoji) = 0 OR length(p_emoji) > 32 THEN
    RAISE EXCEPTION 'Unknown reaction' USING ERRCODE = '22023';
  END IF;

  -- The UPDATE takes the row lock, so two calls for the same message run one
  -- after the other and the second starts from what the first wrote.
  UPDATE public.stage_chat_messages m
  SET reactions = (
    SELECT CASE
      WHEN jsonb_array_length(next.people) = 0 THEN coalesce(m.reactions, '{}'::jsonb) - p_emoji
      ELSE jsonb_set(coalesce(m.reactions, '{}'::jsonb), ARRAY[p_emoji], next.people)
    END
    FROM (
      SELECT coalesce(jsonb_agg(person ORDER BY person), '[]'::jsonb) AS people
      FROM (
        SELECT DISTINCT lower(value) AS person
        FROM jsonb_array_elements_text(coalesce(m.reactions -> p_emoji, '[]'::jsonb))
        WHERE lower(value) <> v_wallet
        UNION
        SELECT v_wallet WHERE p_on
      ) everyone
    ) next
  )
  WHERE m.id = p_message_id
  RETURNING m.reactions INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.set_stage_chat_reaction(uuid, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_stage_chat_reaction(uuid, text, boolean) TO anon, authenticated, service_role;
