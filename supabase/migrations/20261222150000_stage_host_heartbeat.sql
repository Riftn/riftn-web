-- A host who closes the tab or whose app is killed never gets to end their
-- stage, so the room stayed "live" and silent until the 30-minute idle sweep.
-- The host's device now checks in every half minute; a stage whose host has
-- stopped checking in, and where nobody has spoken since, is closed after
-- three minutes.
--
-- Kept in its own table rather than on audio_spaces: a write there is
-- broadcast to every open Stages list and room, twice a minute per stage.
--
-- A stage whose host never checked in (an older client) has no row here and is
-- left to the idle sweep exactly as before.

CREATE TABLE IF NOT EXISTS public.stage_host_heartbeats (
  space_id uuid PRIMARY KEY REFERENCES public.audio_spaces(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stage_host_heartbeats ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stage_host_heartbeats FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.touch_stage_host(space_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  w text := public.get_request_wallet_address();
BEGIN
  IF w IS NULL OR w = '' THEN RETURN false; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.audio_spaces s
    WHERE s.id = touch_stage_host.space_id
      AND s.status = 'live'
      AND lower(s.host_wallet_address) = w
  ) THEN
    RETURN false;
  END IF;

  INSERT INTO public.stage_host_heartbeats AS h (space_id, seen_at)
  VALUES (touch_stage_host.space_id, now())
  ON CONFLICT ON CONSTRAINT stage_host_heartbeats_pkey DO UPDATE SET seen_at = now()
  WHERE h.seen_at < now() - interval '10 seconds';
  RETURN true;
END; $function$;

REVOKE ALL ON FUNCTION public.touch_stage_host(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.touch_stage_host(uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.end_hostless_stages()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  ended_ids uuid[];
BEGIN
  WITH ended AS (
    UPDATE public.audio_spaces s
    SET status = 'ended', ended_at = now(), listener_count = 0, speaker_count = 0
    FROM public.stage_host_heartbeats h
    WHERE h.space_id = s.id
      AND s.status = 'live'
      AND h.seen_at < now() - interval '3 minutes'
      -- Speakers still talking keep the room up without its host.
      AND GREATEST(COALESCE(s.last_speech_at, s.started_at), s.started_at) < now() - interval '3 minutes'
    RETURNING s.id
  )
  SELECT array_agg(id) INTO ended_ids FROM ended;

  -- Check-ins are only read for live stages.
  DELETE FROM public.stage_host_heartbeats h
  USING public.audio_spaces s
  WHERE s.id = h.space_id AND s.status = 'ended';

  IF ended_ids IS NULL THEN RETURN 0; END IF;

  UPDATE public.space_participants SET left_at = now()
  WHERE space_id = ANY(ended_ids) AND left_at IS NULL;

  RETURN array_length(ended_ids, 1);
END; $function$;

REVOKE ALL ON FUNCTION public.end_hostless_stages() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.end_hostless_stages() TO service_role;

DO $schedule$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'stage-host-heartbeat') THEN
      PERFORM cron.unschedule('stage-host-heartbeat');
    END IF;
    PERFORM cron.schedule('stage-host-heartbeat', '* * * * *', 'SELECT public.end_hostless_stages()');
  END IF;
END $schedule$;
