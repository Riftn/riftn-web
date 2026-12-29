-- Private build mode.
--
-- 1. Private requests. A request posted with the Private switch on is seen
--    only by its poster and the board's owners until the poster makes it
--    public. Public rows are unchanged for everyone. Comments follow their
--    request: a private request's thread is hidden the same way.
-- 2. Builder apps start private. A new build opens only for its owner
--    (signed preview address) until they publish it.
-- 3. Publish to Arcade. An owner can put a published Builder app on the
--    Arcade page; miniapp_apps.arcade_at marks it.
--
-- Idempotent. Apply live with SQL; git-pushed migrations don't auto-apply.

-- 1 ---------------------------------------------------------------------------
ALTER TABLE public.feature_requests ADD COLUMN IF NOT EXISTS is_private boolean NOT NULL DEFAULT false;
ALTER TABLE public.feature_requests ADD COLUMN IF NOT EXISTS made_public_at timestamptz;
CREATE INDEX IF NOT EXISTS idx_feature_requests_private
  ON public.feature_requests (lower(author_wallet_address)) WHERE is_private;

-- Who may read a private row: its poster and the board owners, on a signed
-- wallet session (the same check every wallet-scoped write uses).
CREATE OR REPLACE FUNCTION public.can_see_private_feature_request(p_author text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(public.get_request_wallet_address(), '') <> ''
     AND (lower(p_author) = public.get_request_wallet_address()
          OR public.is_feature_request_status_editor());
$$;
REVOKE ALL ON FUNCTION public.can_see_private_feature_request(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_see_private_feature_request(text) TO anon, authenticated;

-- Narrow the existing public-read policies in place.
ALTER POLICY "Anyone can view feature requests" ON public.feature_requests
  USING (NOT is_private OR public.can_see_private_feature_request(author_wallet_address));

-- The subquery runs under the policy above, so a private request's comments
-- are visible exactly when the request is.
ALTER POLICY "Anyone can view comments" ON public.feature_request_comments
  USING (EXISTS (SELECT 1 FROM public.feature_requests r WHERE r.id = feature_request_id));

-- The poster (or a board owner) moves a request between private and public.
CREATE OR REPLACE FUNCTION public.set_feature_request_private(p_id uuid, p_private boolean)
RETURNS public.feature_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_me text := COALESCE(public.get_request_wallet_address(), '');
  v_row public.feature_requests;
BEGIN
  IF v_me = '' THEN
    RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_row FROM public.feature_requests WHERE id = p_id;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Request not found' USING ERRCODE = 'P0002';
  END IF;
  IF lower(v_row.author_wallet_address) <> v_me AND NOT public.is_feature_request_status_editor() THEN
    RAISE EXCEPTION 'Only the poster can change who sees this request' USING ERRCODE = '42501';
  END IF;

  UPDATE public.feature_requests
     SET is_private = COALESCE(p_private, false),
         made_public_at = CASE WHEN COALESCE(p_private, false) THEN made_public_at
                               ELSE COALESCE(made_public_at, now()) END
   WHERE id = p_id
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.set_feature_request_private(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_feature_request_private(uuid, boolean) TO anon, authenticated;

-- 2 ---------------------------------------------------------------------------
ALTER TABLE public.builder_projects ALTER COLUMN is_public SET DEFAULT false;

-- 3 ---------------------------------------------------------------------------
ALTER TABLE public.miniapp_apps ADD COLUMN IF NOT EXISTS arcade_at timestamptz;
CREATE INDEX IF NOT EXISTS miniapp_apps_arcade_idx
  ON public.miniapp_apps (arcade_at DESC) WHERE arcade_at IS NOT NULL;

-- The owner of a Builder app puts its store listing on the Arcade (or takes
-- it off). The app must be published first; an unpublished listing is not
-- live, so the Arcade never shows it.
CREATE OR REPLACE FUNCTION public.set_builder_app_arcade(p_project uuid, p_on boolean)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_me text := COALESCE(public.get_request_wallet_address(), '');
  v_listing uuid;
  v_at timestamptz;
BEGIN
  IF v_me = '' THEN
    RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501';
  END IF;
  SELECT miniapp_app_id INTO v_listing
    FROM public.builder_projects
   WHERE id = p_project AND lower(wallet) = v_me;
  IF v_listing IS NULL THEN
    RAISE EXCEPTION 'Publish the app first' USING ERRCODE = 'P0002';
  END IF;
  UPDATE public.miniapp_apps
     SET arcade_at = CASE WHEN COALESCE(p_on, false) THEN COALESCE(arcade_at, now()) ELSE NULL END
   WHERE id = v_listing
  RETURNING arcade_at INTO v_at;
  RETURN v_at;
END;
$$;
REVOKE ALL ON FUNCTION public.set_builder_app_arcade(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_builder_app_arcade(uuid, boolean) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
