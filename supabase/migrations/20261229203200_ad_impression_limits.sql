-- A view can arrive after another view has used the last of a shared balance.
-- Lock in the same order as creator support, then recheck the limits at billing.

CREATE OR REPLACE FUNCTION public.ads_track_impression(
  p_serve_id uuid, p_campaign uuid, p_creative uuid,
  p_viewer_key text, p_viewer_wallet text, p_tier text,
  p_surface text, p_price numeric, p_share numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  campaign ad_campaigns%ROWTYPE;
  account ad_accounts%ROWTYPE;
  daily_spend numeric;
  v_charge numeric;
BEGIN
  SELECT * INTO campaign FROM ad_campaigns WHERE id = p_campaign FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'campaign_missing');
  END IF;

  IF EXISTS (SELECT 1 FROM ad_events WHERE serve_id = p_serve_id AND event_type = 'impression') THEN
    RETURN jsonb_build_object('duplicate', true);
  END IF;
  IF p_price IS NULL OR p_price <= 0 OR p_price >= 'Infinity'::numeric
     OR p_share IS NULL OR p_share < 0 OR p_share > p_price THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'bad_price');
  END IF;
  IF campaign.status <> 'active' OR campaign.start_at > now() OR campaign.end_at <= now()
     OR NOT EXISTS (SELECT 1 FROM ad_creatives WHERE id = p_creative AND campaign_id = p_campaign AND status = 'approved') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'inactive');
  END IF;
  SELECT * INTO account FROM ad_accounts WHERE wallet_address = campaign.wallet_address FOR UPDATE;
  IF NOT FOUND OR account.status <> 'active' OR account.balance_usd <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'insufficient_balance');
  END IF;

  IF EXISTS (SELECT 1 FROM ad_frequency WHERE campaign_id = p_campaign AND viewer_key = p_viewer_key
             AND day = current_date AND impressions >= campaign.frequency_cap) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'frequency_cap');
  END IF;
  SELECT coalesce(sum(spend_usd), 0) INTO daily_spend FROM ad_daily_stats
    WHERE campaign_id = p_campaign AND day = current_date;
  v_charge := least(round(p_price, 6), campaign.total_budget_usd - campaign.spent_usd,
                    campaign.daily_budget_usd - daily_spend, account.balance_usd);
  IF v_charge <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'budget_exhausted');
  END IF;

  INSERT INTO ad_events (serve_id, campaign_id, creative_id, event_type, viewer_wallet,
                         viewer_key, viewer_tier, surface, price_usd, viewer_share_usd)
  VALUES (p_serve_id, p_campaign, p_creative, 'impression', nullif(lower(coalesce(p_viewer_wallet,'')),''),
          p_viewer_key, p_tier, p_surface, v_charge, least(p_share, v_charge))
  ON CONFLICT (serve_id, event_type) DO NOTHING;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('duplicate', true);
  END IF;

  UPDATE ad_campaigns
  SET spent_usd = spent_usd + v_charge,
      status = CASE WHEN spent_usd + v_charge >= total_budget_usd THEN 'completed' ELSE status END
  WHERE id = p_campaign;

  UPDATE ad_accounts
  SET balance_usd = balance_usd - v_charge,
      total_spent_usd = total_spent_usd + v_charge,
      updated_at = now()
  WHERE wallet_address = campaign.wallet_address;

  INSERT INTO ad_frequency (viewer_key, campaign_id, day, impressions)
  VALUES (p_viewer_key, p_campaign, current_date, 1)
  ON CONFLICT (viewer_key, campaign_id, day)
  DO UPDATE SET impressions = ad_frequency.impressions + 1;

  INSERT INTO ad_daily_stats AS s (campaign_id, creative_id, day, impressions, clicks, spend_usd, viewer_share_usd, by_tier)
  VALUES (p_campaign, p_creative, current_date, 1, 0, v_charge, least(p_share, v_charge),
          jsonb_build_object(p_tier, jsonb_build_object('impressions', 1, 'clicks', 0, 'spend', v_charge)))
  ON CONFLICT (campaign_id, creative_id, day) DO UPDATE SET
    impressions = s.impressions + 1,
    spend_usd = s.spend_usd + EXCLUDED.spend_usd,
    viewer_share_usd = s.viewer_share_usd + EXCLUDED.viewer_share_usd,
    by_tier = jsonb_set(
      coalesce(s.by_tier, '{}'::jsonb),
      ARRAY[p_tier],
      jsonb_build_object(
        'impressions', coalesce((s.by_tier -> p_tier ->> 'impressions')::int, 0) + 1,
        'clicks',      coalesce((s.by_tier -> p_tier ->> 'clicks')::int, 0),
        'spend',       coalesce((s.by_tier -> p_tier ->> 'spend')::numeric, 0) + v_charge
      )
    );

  IF p_viewer_wallet IS NOT NULL AND p_viewer_wallet <> '' AND least(p_share, v_charge) > 0 THEN
    INSERT INTO ad_earnings (wallet_address, total_earned_usd)
    VALUES (lower(p_viewer_wallet), least(p_share, v_charge))
    ON CONFLICT (wallet_address) DO UPDATE SET
      total_earned_usd = ad_earnings.total_earned_usd + least(p_share, v_charge),
      updated_at = now();
  END IF;

  RETURN jsonb_build_object('ok', true, 'charged', v_charge);
END;
$$;

REVOKE ALL ON FUNCTION public.ads_track_impression(uuid, uuid, uuid, text, text, text, text, numeric, numeric)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ads_track_impression(uuid, uuid, uuid, text, text, text, text, numeric, numeric)
  TO service_role;
