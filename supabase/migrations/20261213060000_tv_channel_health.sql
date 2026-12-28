-- Live TV: a scheduled check keeps the channel list honest.
--
-- tv-channel-health loads each channel's playlist from the server twice a day,
-- switches off channels whose stream is gone, switches them back on when they
-- return, and brings in working channels from the source playlist.

ALTER TABLE public.tv_channels_verified
  ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS check_status text,
  ADD COLUMN IF NOT EXISTS check_failures integer NOT NULL DEFAULT 0,
  -- null: added by hand or before the checker. candidate: from the source,
  -- not shown yet. on / off: set by the checker.
  ADD COLUMN IF NOT EXISTS auto_state text CHECK (auto_state IN ('candidate', 'on', 'off')),
  -- false: desktop browsers cannot read the playlist (no cross-origin access).
  ADD COLUMN IF NOT EXISTS web_playable boolean;

CREATE INDEX IF NOT EXISTS idx_tv_channels_last_checked
  ON public.tv_channels_verified (last_checked_at NULLS FIRST);

CREATE TABLE IF NOT EXISTS public.tv_channel_check_state (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  last_sync_at timestamptz
);
ALTER TABLE public.tv_channel_check_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tv_channel_check_state FROM anon, authenticated;
GRANT ALL ON public.tv_channel_check_state TO service_role;

-- Scheduler key: the cron job reads it from the vault and the function checks
-- it through this RPC, so nobody else can start a run.
SELECT vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text, 'tv_channel_check_key')
WHERE NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'tv_channel_check_key');

CREATE OR REPLACE FUNCTION public.tv_channel_check_authorized(p_token text)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS(SELECT 1 FROM vault.decrypted_secrets WHERE name = 'tv_channel_check_key' AND decrypted_secret = p_token) $$;
REVOKE ALL ON FUNCTION public.tv_channel_check_authorized(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tv_channel_check_authorized(text) TO service_role;

DO $schedule$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'tv-channel-health') THEN
    PERFORM cron.unschedule('tv-channel-health');
  END IF;
  -- 100 channels every 30 minutes: each one is looked at about twice a day.
  PERFORM cron.schedule('tv-channel-health', '11,41 * * * *', $job$
    SELECT net.http_post(
      url := 'https://aigxuutjaqsywioxjefr.supabase.co/functions/v1/tv-channel-health',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tv_channel_check_key' LIMIT 1)),
      body := '{}'::jsonb,
      timeout_milliseconds := 55000
    );
  $job$);
END $schedule$;
