-- Leaderboard > Affiliates > "Link views": rank people by how many visitors
-- opened their invite link. Rows in affiliate_page_views stay owner-only
-- (visitor ids are private); this hands out only per-owner totals.
-- Owners opening their own link are already removed when the visit is
-- recorded (record_affiliate_page_view), so own visits never count here.
CREATE OR REPLACE FUNCTION public.get_affiliate_link_view_leaderboard(
  p_since TIMESTAMPTZ DEFAULT NULL
) RETURNS TABLE(owner_address TEXT, views BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lower(v.owner_address) AS owner_address, count(*)::BIGINT AS views
  FROM public.affiliate_page_views v
  WHERE p_since IS NULL OR v.viewed_at >= p_since
  GROUP BY lower(v.owner_address)
  ORDER BY views DESC
  LIMIT 500;
$$;

REVOKE ALL ON FUNCTION public.get_affiliate_link_view_leaderboard(TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_affiliate_link_view_leaderboard(TIMESTAMPTZ) TO anon, authenticated;
