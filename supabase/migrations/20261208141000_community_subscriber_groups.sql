-- =============================================================================
-- Subscriber group chats: one group per creator subscription plan.
-- =============================================================================
-- A creator links a group to one of their plans (communities.subscriber_plan_id
-- = the API's plan id). Everyone with a live subscription to that plan is added
-- to the group, and taken out again when the subscription ends.
--
-- Subscriptions live in the API, so the API does the matching: about once a
-- minute it reads the linked groups from the `subscriber-groups` edge function,
-- checks that the plan really belongs to the group's owner (a group pointing at
-- someone else's plan is ignored), and hands back the full list of current
-- subscribers. community_subscriber_sync then makes the group match it.
--
-- Rules:
--   * Only people this sync added are ever removed by it. The owner, admins and
--     anyone the owner let in by hand are never touched.
--   * Someone who leaves is not added back while the same subscription runs.
--     If it ends and they subscribe again later, they are added again.
--   * Banned rows stay banned. A pending join request from a subscriber is
--     approved.
--   * Auto-adds do not ping the owner with "joined your community".
-- =============================================================================

ALTER TABLE public.communities
  ADD COLUMN IF NOT EXISTS subscriber_plan_id TEXT;

ALTER TABLE public.communities DROP CONSTRAINT IF EXISTS communities_subscriber_plan_id_check;
ALTER TABLE public.communities ADD CONSTRAINT communities_subscriber_plan_id_check CHECK (
  subscriber_plan_id IS NULL OR subscriber_plan_id ~ '^[0-9]{1,12}$'
);

-- One group per plan per owner.
CREATE UNIQUE INDEX IF NOT EXISTS communities_subscriber_plan_idx
  ON public.communities (lower(creator_wallet_address), subscriber_plan_id)
  WHERE subscriber_plan_id IS NOT NULL;

-- Who the sync put in, so it only ever takes out its own.
CREATE TABLE IF NOT EXISTS public.community_subscriber_added (
  community_id   UUID NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  wallet_address TEXT NOT NULL,
  added_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, wallet_address)
);
ALTER TABLE public.community_subscriber_added ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_subscriber_added FROM anon, authenticated;

-- Make one group's subscriber members match _wallets exactly.
CREATE OR REPLACE FUNCTION public.community_subscriber_sync(_community_id UUID, _wallets TEXT[])
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w       TEXT;
  want    TEXT[];
  added   INTEGER := 0;
  removed INTEGER := 0;
  n       INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.communities WHERE id = _community_id AND subscriber_plan_id IS NOT NULL) THEN
    RETURN jsonb_build_object('error', 'not_a_subscriber_group');
  END IF;

  SELECT coalesce(array_agg(DISTINCT lower(x)), '{}') INTO want
    FROM unnest(coalesce(_wallets, '{}')) AS x
   WHERE lower(x) ~ '^0x[0-9a-f]{40}$';

  PERFORM set_config('dehub.community_privileged', '1', true);
  PERFORM set_config('riftn.community_auto_add', '1', true);

  -- Subscriptions that ended: out, unless they are owner/admin.
  FOR w IN
    SELECT a.wallet_address FROM public.community_subscriber_added a
     WHERE a.community_id = _community_id
       AND NOT (a.wallet_address = ANY (want))
  LOOP
    DELETE FROM public.community_members
     WHERE community_id = _community_id AND wallet_address = w
       AND role = 'member' AND status IN ('active', 'pending');
    GET DIAGNOSTICS n = ROW_COUNT;
    removed := removed + n;
    DELETE FROM public.community_subscriber_added
     WHERE community_id = _community_id AND wallet_address = w;
  END LOOP;

  -- New subscribers: in.
  FOR w IN
    SELECT x FROM unnest(want) AS x
     WHERE NOT EXISTS (
       SELECT 1 FROM public.community_subscriber_added a
        WHERE a.community_id = _community_id AND a.wallet_address = x)
  LOOP
    INSERT INTO public.community_members (community_id, wallet_address, role, status, permissions)
    VALUES (_community_id, w, 'member', 'active', '{}'::jsonb)
    ON CONFLICT (community_id, wallet_address) DO UPDATE
       SET status = 'active'
     WHERE community_members.status = 'pending';
    GET DIAGNOSTICS n = ROW_COUNT;
    added := added + n;
    -- Only track rows this sync owns: someone already in (owner, admin, let in
    -- by hand) or banned is left alone and never removed by it later.
    IF n > 0 THEN
      INSERT INTO public.community_subscriber_added (community_id, wallet_address)
      VALUES (_community_id, w)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  PERFORM set_config('riftn.community_auto_add', '0', true);
  PERFORM set_config('dehub.community_privileged', '0', true);
  RETURN jsonb_build_object('added', added, 'removed', removed, 'subscribers', coalesce(array_length(want, 1), 0));
END;
$$;
REVOKE ALL ON FUNCTION public.community_subscriber_sync(UUID, TEXT[]) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.community_subscriber_sync(UUID, TEXT[]) TO service_role;
