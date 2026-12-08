-- Telegram broadcast bot
-- ======================
-- dehub.io/bots shipped as a demo: three hardcoded subscribers, campaigns kept
-- in localStorage, sends simulated inside the page. This is the other half.
--
--   telegram_bot          one row. The BotFather token lives here and is never
--                         returned to a browser; the dashboard only ever sees
--                         the @username. Whoever connects it owns it, and only
--                         that wallet can queue a broadcast afterwards.
--   telegram_groups       groups the bot was added to, plus how many members it
--                         has seen in each.
--   telegram_subscribers  people the bot has seen. `started_at` is the line that
--                         matters: Telegram refuses to let a bot message anyone
--                         who has not pressed Start, so a member captured out of
--                         a group is a lead, not an audience, until they do.
--   telegram_broadcasts   a campaign and when it is due.
--   telegram_deliveries   one row per recipient per campaign, keyed on the pair,
--                         so a tick that runs twice cannot send twice.
--
-- No client role can read any of this. The page talks to the telegram-broadcast
-- edge function with the owner's wallet token and the function works as
-- service_role. The one exception is the cron key check below, which exists so
-- a public caller cannot make the bot send on its own timing.

-- ─── Tables ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.telegram_bot (
  id             smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  owner_wallet   text,
  bot_token      text,
  bot_id         text,
  username       text,
  webhook_secret text,
  connected_at   timestamptz,
  connected_by   text,
  last_ok_at     timestamptz,
  last_error     text
);
ALTER TABLE public.telegram_bot ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.telegram_bot FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.telegram_groups (
  chat_id      bigint PRIMARY KEY,
  title        text,
  username     text,
  kind         text,
  bot_is_admin boolean NOT NULL DEFAULT false,
  added_at     timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.telegram_groups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.telegram_groups FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.telegram_subscribers (
  tg_user_id     bigint PRIMARY KEY,
  username       text,
  first_name     text,
  last_name      text,
  state          text NOT NULL DEFAULT 'active'
                 CHECK (state IN ('active', 'stopped', 'blocked')),
  -- 'start' = pressed Start on the bot, 'group' = seen in a group the bot is in.
  source         text NOT NULL DEFAULT 'group' CHECK (source IN ('start', 'group')),
  source_chat_id bigint,
  -- NULL until they press Start. Everything a broadcast can reach has a value.
  started_at     timestamptz,
  seen_at        timestamptz NOT NULL DEFAULT now(),
  changed_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS telegram_subscribers_reachable_idx
  ON public.telegram_subscribers (tg_user_id) WHERE state = 'active' AND started_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS telegram_subscribers_changed_idx
  ON public.telegram_subscribers (changed_at DESC);
ALTER TABLE public.telegram_subscribers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.telegram_subscribers FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.telegram_broadcasts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title      text NOT NULL,
  body       text NOT NULL,
  run_at     timestamptz NOT NULL DEFAULT now(),
  status     text NOT NULL DEFAULT 'queued'
             CHECK (status IN ('queued', 'sending', 'sent', 'cancelled')),
  audience   integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by text,
  sent_at    timestamptz,
  -- The composer mints one per review dialog, so a double-clicked confirm
  -- queues one campaign rather than two identical ones.
  request_id uuid UNIQUE
);
CREATE INDEX IF NOT EXISTS telegram_broadcasts_due_idx
  ON public.telegram_broadcasts (run_at) WHERE status IN ('queued', 'sending');
ALTER TABLE public.telegram_broadcasts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.telegram_broadcasts FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.telegram_deliveries (
  broadcast_id uuid NOT NULL REFERENCES public.telegram_broadcasts(id) ON DELETE CASCADE,
  tg_user_id   bigint NOT NULL,
  -- 'sending' is the reservation a tick takes before it calls Telegram, so two
  -- ticks running at once cannot both pick up the same recipient.
  status       text NOT NULL CHECK (status IN ('sending', 'sent', 'blocked', 'failed')),
  tg_message_id bigint,
  error        text,
  sent_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (broadcast_id, tg_user_id)
);
ALTER TABLE public.telegram_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.telegram_deliveries FROM anon, authenticated;

GRANT ALL ON public.telegram_bot TO service_role;
GRANT ALL ON public.telegram_groups TO service_role;
GRANT ALL ON public.telegram_subscribers TO service_role;
GRANT ALL ON public.telegram_broadcasts TO service_role;
GRANT ALL ON public.telegram_deliveries TO service_role;

-- ─── Aggregates ─────────────────────────────────────────────────────────────
-- The dashboard polls, so it must not pull one row per delivery to count them.

CREATE OR REPLACE FUNCTION public.telegram_broadcast_counts()
RETURNS TABLE (broadcast_id uuid, status text, total bigint)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d.broadcast_id, d.status, count(*) AS total
    FROM public.telegram_deliveries d
   GROUP BY d.broadcast_id, d.status
$$;
REVOKE ALL ON FUNCTION public.telegram_broadcast_counts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_broadcast_counts() TO service_role;

CREATE OR REPLACE FUNCTION public.telegram_group_summary()
RETURNS TABLE (
  chat_id bigint, title text, username text, kind text, bot_is_admin boolean,
  added_at timestamptz, captured bigint, reachable bigint
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT g.chat_id, g.title, g.username, g.kind, g.bot_is_admin, g.added_at,
         count(s.tg_user_id) AS captured,
         count(s.tg_user_id) FILTER (
           WHERE s.state = 'active' AND s.started_at IS NOT NULL
         ) AS reachable
    FROM public.telegram_groups g
    LEFT JOIN public.telegram_subscribers s ON s.source_chat_id = g.chat_id
   GROUP BY g.chat_id, g.title, g.username, g.kind, g.bot_is_admin, g.added_at, g.last_seen_at
   ORDER BY g.last_seen_at DESC
   LIMIT 50
$$;
REVOKE ALL ON FUNCTION public.telegram_group_summary() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_group_summary() TO service_role;

-- ─── Scheduler ──────────────────────────────────────────────────────────────
-- The tick that actually sends is a cron job, not a browser: a broadcast queued
-- for 09:00 has to go out whether or not anyone has the dashboard open.

DO $vault$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'telegram_broadcast_scheduler_key') THEN
    PERFORM vault.create_secret(
      replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
      'telegram_broadcast_scheduler_key',
      'Cron key for telegram-broadcast ticks'
    );
  END IF;
END $vault$;

CREATE OR REPLACE FUNCTION public.telegram_broadcast_scheduler_authorized(p_token text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets
     WHERE name = 'telegram_broadcast_scheduler_key'
       AND decrypted_secret = p_token
  )
$$;
REVOKE ALL ON FUNCTION public.telegram_broadcast_scheduler_authorized(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_broadcast_scheduler_authorized(text) TO service_role;

DO $schedule$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'telegram-broadcast-tick') THEN
    PERFORM cron.unschedule('telegram-broadcast-tick');
  END IF;
  PERFORM cron.schedule('telegram-broadcast-tick', '* * * * *', $job$
    SELECT net.http_post(
      url := 'https://aigxuutjaqsywioxjefr.supabase.co/functions/v1/telegram-broadcast',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (
          SELECT decrypted_secret FROM vault.decrypted_secrets
           WHERE name = 'telegram_broadcast_scheduler_key' LIMIT 1
        )
      ),
      body := '{"action":"tick"}'::jsonb,
      timeout_milliseconds := 55000
    );
  $job$);
END $schedule$;
