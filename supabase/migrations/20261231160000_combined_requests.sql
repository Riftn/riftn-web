-- Several requests that ask for the same work are combined into one. The
-- originals stay readable by link with their comments and votes, but only the
-- request they were combined into can earn shipped points.
ALTER TABLE public.feature_requests
  ADD COLUMN IF NOT EXISTS combined_into uuid REFERENCES public.feature_requests(id) ON DELETE SET NULL;
ALTER TABLE public.feature_requests DROP CONSTRAINT IF EXISTS feature_requests_not_combined_into_itself;
ALTER TABLE public.feature_requests ADD CONSTRAINT feature_requests_not_combined_into_itself
  CHECK (combined_into IS NULL OR combined_into <> id);
CREATE INDEX IF NOT EXISTS feature_requests_combined_into_idx
  ON public.feature_requests (combined_into) WHERE combined_into IS NOT NULL;

-- Only the team combines requests.
CREATE OR REPLACE FUNCTION public.feature_request_counts_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') OR public.is_feature_request_status_editor() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'open';
    NEW.status_note := NULL;
    NEW.shipped_url := NULL;
    NEW.shipped_model := NULL;
    NEW.combined_into := NULL;
    NEW.vote_count := 0;
    NEW.comment_count := 0;
    NEW.created_at := now();
  ELSE
    NEW.author_wallet_address := OLD.author_wallet_address;
    NEW.shipped_url := OLD.shipped_url;
    NEW.combined_into := OLD.combined_into;
    NEW.vote_count := OLD.vote_count;
    NEW.comment_count := OLD.comment_count;
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END $function$;

-- From 1 January 2027 a comment needs words (or a picture, voice note or
-- video) to earn points. Everything written before keeps counting.
ALTER TABLE public.feature_request_comments ADD COLUMN IF NOT EXISTS earns boolean NOT NULL DEFAULT true;
CREATE OR REPLACE FUNCTION public.feature_request_comment_earns() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.earns := NEW.created_at < '2027-01-01T00:00:00Z'::timestamptz
    OR NEW.media_url IS NOT NULL
    OR regexp_replace(coalesce(NEW.content, ''), '@[[:alnum:]_.-]+', '', 'g') ~ '[[:alnum:]]';
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.feature_request_comment_earns() FROM PUBLIC, anon, authenticated;
-- Named to run after zz_made_at, which sets the real date.
DROP TRIGGER IF EXISTS zzz_comment_earns ON public.feature_request_comments;
CREATE TRIGGER zzz_comment_earns BEFORE INSERT OR UPDATE ON public.feature_request_comments
  FOR EACH ROW EXECUTE FUNCTION public.feature_request_comment_earns();

-- Combined requests never count as shipped, and from 1 January 2027 a vote on
-- your own request earns nothing.
CREATE OR REPLACE FUNCTION public.builder_request_activity(p_since timestamptz)
RETURNS TABLE (id uuid, author_wallet_address text, status text, vote_count integer,
               created_at timestamptz, updated_at timestamptz, shipped_at timestamptz,
               period_votes integer)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT r.id, r.author_wallet_address,
         CASE WHEN r.combined_into IS NULL THEN r.status ELSE 'combined' END,
         (r.vote_count - coalesce(own.points, 0))::integer, r.created_at, r.updated_at,
         s.shipped_at, coalesce(v.points, 0)::integer
  FROM public.feature_requests r
  LEFT JOIN public.feature_request_ship_dates s ON s.request_id = r.id
  LEFT JOIN (
    SELECT o.feature_request_id, sum(o.vote_type) AS points
    FROM public.feature_request_votes o
    JOIN public.feature_requests mine ON mine.id = o.feature_request_id
      AND lower(mine.author_wallet_address) = lower(o.wallet_address)
    WHERE coalesce(o.recast_at, o.created_at) >= '2027-01-01T00:00:00Z'::timestamptz
    GROUP BY o.feature_request_id
  ) own ON own.feature_request_id = r.id
  LEFT JOIN (
    SELECT t.feature_request_id, sum(t.vote_type) AS points
    FROM public.feature_request_votes t
    JOIN public.feature_requests voted ON voted.id = t.feature_request_id
    WHERE p_since IS NOT NULL AND coalesce(t.recast_at, t.created_at) >= p_since
      AND NOT (lower(voted.author_wallet_address) = lower(t.wallet_address)
               AND coalesce(t.recast_at, t.created_at) >= '2027-01-01T00:00:00Z'::timestamptz)
    GROUP BY t.feature_request_id
  ) v ON v.feature_request_id = r.id
$$;
