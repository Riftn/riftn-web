-- Ad earnings are paid out in app tokens by the Riftn API. It reads what is
-- owed and records what it paid through the ad-settlement function only.
ALTER TABLE public.ad_creator_support_sessions ADD COLUMN IF NOT EXISTS settled_at timestamptz;

CREATE OR REPLACE FUNCTION public.ads_settlement_owed(p_limit integer DEFAULT 200)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(r), '[]'::jsonb) FROM (
    SELECT e.wallet_address AS wallet,
           e.total_earned_usd::text AS earned,
           e.total_paid_usd::text AS paid,
           coalesce((
             SELECT jsonb_agg(jsonb_build_object('id', s.id, 'postId', s.post_id, 'share', s.creator_share_usd::text) ORDER BY s.credited_at)
             FROM ad_creator_support_sessions s
             WHERE lower(s.creator_wallet) = e.wallet_address AND s.credited_at IS NOT NULL AND s.settled_at IS NULL
           ), '[]'::jsonb) AS support
    FROM ad_earnings e
    WHERE e.total_earned_usd > e.total_paid_usd
    ORDER BY e.updated_at
    LIMIT greatest(1, least(coalesce(p_limit, 200), 500))
  ) r;
$$;

-- Paid only ever goes up, and never past what was earned.
CREATE OR REPLACE FUNCTION public.ads_mark_settled(p_wallet text, p_paid numeric, p_sessions uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_paid numeric;
BEGIN
  IF p_paid IS NULL OR p_paid < 0 THEN RETURN jsonb_build_object('error', 'bad amount'); END IF;
  UPDATE ad_earnings
     SET total_paid_usd = greatest(total_paid_usd, least(p_paid, total_earned_usd))
   WHERE wallet_address = lower(p_wallet)
  RETURNING total_paid_usd INTO v_paid;
  UPDATE ad_creator_support_sessions
     SET settled_at = now()
   WHERE id = ANY(coalesce(p_sessions, '{}'::uuid[]))
     AND lower(creator_wallet) = lower(p_wallet)
     AND credited_at IS NOT NULL AND settled_at IS NULL;
  RETURN jsonb_build_object('paid', v_paid);
END;
$$;

REVOKE ALL ON FUNCTION public.ads_settlement_owed(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ads_mark_settled(text, numeric, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ads_settlement_owed(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.ads_mark_settled(text, numeric, uuid[]) TO service_role;
