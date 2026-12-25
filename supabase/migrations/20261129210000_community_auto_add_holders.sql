-- =============================================================================
-- Auto-add holders: a community can add every app user holding enough tokens.
-- =============================================================================
-- Set communities.auto_add_min_balance (tokens, at least 1M) and the database
-- adds every account whose own balance (wallet + staked + in-app, as on their
-- badge) is at or above it. First used for Riftn Whales at 10M.
--
-- Balances live in the API, so every 15 minutes the database asks
-- api.dehub.io/api/badge/holders?min=... through pg_net, reads the reply on the
-- next tick and adds whoever is new. No secret involved: the list is public.
--
-- Rules:
--   * Each wallet is auto-added once per community (community_auto_added).
--     Someone who leaves, or is removed, is never added back by this.
--   * A pending join request from a holder is approved.
--   * Banned rows and existing members are left exactly as they are.
--   * Auto-adds do not ping the owner with "joined your community".
-- =============================================================================

ALTER TABLE public.communities
  ADD COLUMN IF NOT EXISTS auto_add_min_balance NUMERIC;

ALTER TABLE public.communities DROP CONSTRAINT IF EXISTS communities_auto_add_min_check;
ALTER TABLE public.communities ADD CONSTRAINT communities_auto_add_min_check CHECK (
  auto_add_min_balance IS NULL OR auto_add_min_balance >= 1000000
);

-- Everyone the sync has ever handled, so a leaver is not re-added.
CREATE TABLE IF NOT EXISTS public.community_auto_added (
  community_id   UUID NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  wallet_address TEXT NOT NULL,
  added_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, wallet_address)
);
ALTER TABLE public.community_auto_added ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_auto_added FROM anon, authenticated;

-- One in-flight request per community.
CREATE TABLE IF NOT EXISTS public.community_auto_add_state (
  community_id   UUID PRIMARY KEY REFERENCES public.communities(id) ON DELETE CASCADE,
  net_request_id BIGINT,
  sent_at        TIMESTAMPTZ,
  synced_at      TIMESTAMPTZ,
  last_count     INTEGER,
  last_added     INTEGER,
  last_error     TEXT
);
ALTER TABLE public.community_auto_add_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_auto_add_state FROM anon, authenticated;

-- Owners are not told about members the sync added.
CREATE OR REPLACE FUNCTION public.notify_community_join()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(current_setting('riftn.community_auto_add', true), '') = '1' THEN
    RETURN NEW;
  END IF;
  IF NEW.role = 'member' AND NEW.status IN ('pending', 'active') THEN
    INSERT INTO public.custom_notifications (
      recipient_address, actor_address, type, content, reference_id, reference_title
    )
    SELECT
      lower(c.creator_wallet_address),
      lower(NEW.wallet_address),
      'community_join',
      CASE
        WHEN NEW.status = 'pending' THEN 'requested to join your community'
        ELSE 'joined your community'
      END,
      coalesce(c.slug, c.id::text),
      c.name
    FROM public.communities c
    WHERE c.id = NEW.community_id
      AND lower(c.creator_wallet_address) <> lower(NEW.wallet_address);
  END IF;
  RETURN NEW;
END;
$$;

-- Add a list of holders to one community. Returns how many joined.
CREATE OR REPLACE FUNCTION public.community_auto_add_apply(_community_id UUID, _wallets TEXT[])
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w     TEXT;
  added INTEGER := 0;
  n     INTEGER;
BEGIN
  PERFORM set_config('dehub.community_privileged', '1', true);
  PERFORM set_config('riftn.community_auto_add', '1', true);

  FOR w IN
    SELECT DISTINCT lower(x) FROM unnest(_wallets) AS x
     WHERE lower(x) ~ '^0x[0-9a-f]{40}$'
       AND NOT EXISTS (
         SELECT 1 FROM public.community_auto_added a
          WHERE a.community_id = _community_id AND a.wallet_address = lower(x))
  LOOP
    INSERT INTO public.community_members (community_id, wallet_address, role, status, permissions)
    VALUES (_community_id, w, 'member', 'active', '{}'::jsonb)
    ON CONFLICT (community_id, wallet_address) DO UPDATE
       SET status = 'active'
     WHERE community_members.status = 'pending';
    GET DIAGNOSTICS n = ROW_COUNT;
    added := added + n;

    INSERT INTO public.community_auto_added (community_id, wallet_address)
    VALUES (_community_id, w)
    ON CONFLICT DO NOTHING;
  END LOOP;

  PERFORM set_config('riftn.community_auto_add', '0', true);
  PERFORM set_config('dehub.community_privileged', '0', true);
  RETURN added;
END;
$$;
REVOKE ALL ON FUNCTION public.community_auto_add_apply(UUID, TEXT[]) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.community_auto_add_tick()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  c       RECORD;
  s       public.community_auto_add_state;
  resp    RECORD;
  body    JSONB;
  wallets TEXT[];
  added   INTEGER;
  report  JSONB := '{}'::jsonb;
BEGIN
  FOR c IN SELECT id, auto_add_min_balance FROM public.communities WHERE auto_add_min_balance IS NOT NULL LOOP
    INSERT INTO public.community_auto_add_state (community_id) VALUES (c.id) ON CONFLICT DO NOTHING;
    SELECT * INTO s FROM public.community_auto_add_state WHERE community_id = c.id FOR UPDATE;

    -- Read a reply that has landed.
    IF s.net_request_id IS NOT NULL THEN
      SELECT status_code, content, error_msg INTO resp FROM net._http_response WHERE id = s.net_request_id;
      IF FOUND THEN
        BEGIN
          IF resp.status_code IS DISTINCT FROM 200 THEN
            RAISE EXCEPTION 'http %: %', resp.status_code, left(coalesce(resp.error_msg, resp.content, ''), 200);
          END IF;
          body := resp.content::jsonb;
          IF jsonb_typeof(body #> '{result,addresses}') IS DISTINCT FROM 'array' THEN
            RAISE EXCEPTION 'unexpected reply: %', left(resp.content, 200);
          END IF;
          SELECT array_agg(value) INTO wallets FROM jsonb_array_elements_text(body #> '{result,addresses}');
          added := public.community_auto_add_apply(c.id, coalesce(wallets, '{}'));
          UPDATE public.community_auto_add_state
             SET net_request_id = NULL, synced_at = now(), last_error = NULL,
                 last_count = coalesce(array_length(wallets, 1), 0), last_added = added
           WHERE community_id = c.id;
          report := report || jsonb_build_object(c.id::text, added);
        EXCEPTION WHEN others THEN
          UPDATE public.community_auto_add_state
             SET net_request_id = NULL, last_error = left(SQLERRM, 300)
           WHERE community_id = c.id;
        END;
        CONTINUE;
      ELSIF s.sent_at > now() - interval '2 minutes' THEN
        CONTINUE; -- still waiting
      END IF;
      UPDATE public.community_auto_add_state SET net_request_id = NULL, last_error = 'no reply'
       WHERE community_id = c.id;
    END IF;

    -- Ask again every 15 minutes.
    IF s.sent_at IS NULL OR s.sent_at < now() - interval '14 minutes' THEN
      UPDATE public.community_auto_add_state
         SET net_request_id = net.http_get(
               url := 'https://api.dehub.io/api/badge/holders?min=' || trunc(c.auto_add_min_balance)::text,
               timeout_milliseconds := 30000),
             sent_at = now()
       WHERE community_id = c.id;
    END IF;
  END LOOP;
  RETURN report;
END;
$$;
REVOKE ALL ON FUNCTION public.community_auto_add_tick() FROM public, anon, authenticated;

DO $schedule$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'community-auto-add-holders') THEN
    PERFORM cron.unschedule('community-auto-add-holders');
  END IF;
  PERFORM cron.schedule('community-auto-add-holders', '* * * * *', 'SELECT public.community_auto_add_tick()');
END $schedule$;

-- Riftn Whales: holders of 10M+.
UPDATE public.communities SET auto_add_min_balance = 10000000
 WHERE id = '4b90ed80-e073-4a0b-9789-61200b1bdb32';
