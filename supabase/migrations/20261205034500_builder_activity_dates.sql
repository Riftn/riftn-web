-- A request earns one shipment award. Later edits, votes and status notes
-- must not move that award into another month.
CREATE TABLE public.feature_request_ship_dates (
  request_id uuid PRIMARY KEY REFERENCES public.feature_requests(id) ON DELETE CASCADE,
  shipped_at timestamptz NOT NULL
);
ALTER TABLE public.feature_request_ship_dates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.feature_request_ship_dates FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.feature_request_ship_dates TO anon, authenticated;
CREATE POLICY "Read dates of visible requests" ON public.feature_request_ship_dates
  FOR SELECT USING (EXISTS (SELECT 1 FROM public.feature_requests r WHERE r.id = request_id));

CREATE FUNCTION public.record_feature_request_ship_date() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status IN ('completed', 'shipped') THEN RETURN NEW; END IF;
  INSERT INTO public.feature_request_ship_dates(request_id, shipped_at)
    VALUES (NEW.id, statement_timestamp()) ON CONFLICT (request_id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.record_feature_request_ship_date() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER record_feature_request_ship_date
  AFTER INSERT OR UPDATE OF status ON public.feature_requests
  FOR EACH ROW WHEN (NEW.status IN ('completed','shipped'))
  EXECUTE FUNCTION public.record_feature_request_ship_date();

-- Only the status-change notification dates the transition. A popup
-- acknowledgment can be weeks later. Undated legacy ships count all-time.
INSERT INTO public.feature_request_ship_dates(request_id, shipped_at)
SELECT r.id, min(n.created_at)
FROM public.feature_requests r JOIN public.custom_notifications n
  ON n.reference_id = r.id::text AND lower(n.recipient_address) = lower(r.author_wallet_address)
WHERE n.type = 'feature_request_status' AND n.content = 'shipped'
GROUP BY r.id
ON CONFLICT (request_id) DO NOTHING;

-- An upsert can reverse a vote without creating a new row.
ALTER TABLE public.feature_request_votes ADD COLUMN recast_at timestamptz;
CREATE FUNCTION public.date_feature_request_vote() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.recast_at := statement_timestamp();
  ELSIF NEW.vote_type IS DISTINCT FROM OLD.vote_type THEN
    NEW.recast_at := statement_timestamp();
  ELSE
    NEW.recast_at := OLD.recast_at;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER date_feature_request_vote BEFORE INSERT OR UPDATE ON public.feature_request_votes
  FOR EACH ROW EXECUTE FUNCTION public.date_feature_request_vote();

-- Invoker rights preserve request visibility in both the board and its rankings.
CREATE FUNCTION public.builder_request_activity(p_since timestamptz)
RETURNS TABLE (id uuid, author_wallet_address text, status text, vote_count integer,
               created_at timestamptz, updated_at timestamptz, shipped_at timestamptz,
               period_votes integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT r.id, r.author_wallet_address, r.status, r.vote_count, r.created_at, r.updated_at,
         s.shipped_at, coalesce(v.points, 0)::integer
  FROM public.feature_requests r
  LEFT JOIN public.feature_request_ship_dates s ON s.request_id = r.id
  LEFT JOIN (
    SELECT feature_request_id, sum(vote_type) AS points
    FROM public.feature_request_votes WHERE p_since IS NOT NULL AND coalesce(recast_at, created_at) >= p_since
    GROUP BY feature_request_id
  ) v ON v.feature_request_id = r.id
$$;
REVOKE ALL ON FUNCTION public.builder_request_activity(timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.builder_request_activity(timestamptz) TO anon, authenticated;
