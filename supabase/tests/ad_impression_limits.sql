-- Run against an isolated database with the ad migrations applied.
BEGIN;
DO $$
DECLARE
  advertiser text := '0x' || replace(gen_random_uuid()::text, '-', '') || '12345678';
  viewer text := '0x' || replace(gen_random_uuid()::text, '-', '') || '87654321';
  first_campaign uuid := gen_random_uuid();
  second_campaign uuid := gen_random_uuid();
  first_art uuid := gen_random_uuid();
  second_art uuid := gen_random_uuid();
  receipt uuid := gen_random_uuid();
  result jsonb;
BEGIN
  INSERT INTO ad_accounts(wallet_address, balance_usd, total_deposited_usd) VALUES (advertiser, 1.25, 1.25);
  INSERT INTO ad_campaigns(id, wallet_address, name, status, daily_budget_usd, total_budget_usd, frequency_cap)
    VALUES (first_campaign, advertiser, 'Daily limit', 'active', 1, 2, 1),
           (second_campaign, advertiser, 'Shared balance', 'active', 1, 2, 1);
  INSERT INTO ad_creatives(id, campaign_id, wallet_address, kind, headline, status)
    VALUES (first_art, first_campaign, advertiser, 'text', 'First ad', 'approved'),
           (second_art, second_campaign, advertiser, 'text', 'Second ad', 'approved');

  -- A delayed receipt must still match an eligible campaign and creative.
  result := ads_track_impression(receipt, first_campaign, second_art, viewer, viewer, 'none', 'feed', 0.8, 0.1);
  IF result->>'reason' IS DISTINCT FROM 'inactive' THEN RAISE EXCEPTION 'Wrong creative %', result; END IF;
  UPDATE ad_campaigns SET start_at = now() + interval '1 day' WHERE id = first_campaign;
  result := ads_track_impression(receipt, first_campaign, first_art, viewer, viewer, 'none', 'feed', 0.8, 0.1);
  IF result->>'reason' IS DISTINCT FROM 'inactive' THEN RAISE EXCEPTION 'Future campaign %', result; END IF;
  UPDATE ad_campaigns SET start_at = now() - interval '1 day', end_at = now() WHERE id = first_campaign;
  result := ads_track_impression(receipt, first_campaign, first_art, viewer, viewer, 'none', 'feed', 0.8, 0.1);
  IF result->>'reason' IS DISTINCT FROM 'inactive' THEN RAISE EXCEPTION 'Expired campaign %', result; END IF;
  UPDATE ad_campaigns SET end_at = NULL WHERE id = first_campaign;
  result := ads_track_impression(receipt, first_campaign, first_art, viewer, viewer, 'none', 'feed', 0.8, 0.9);
  IF result->>'reason' IS DISTINCT FROM 'bad_price' THEN RAISE EXCEPTION 'Share exceeds price %', result; END IF;

  result := ads_track_impression(receipt, first_campaign, first_art, viewer, viewer, 'none', 'feed', 0.8, 0.1);
  IF (result->>'charged')::numeric IS DISTINCT FROM 0.8 THEN RAISE EXCEPTION 'First charge %', result; END IF;
  result := ads_track_impression(receipt, first_campaign, first_art, viewer, viewer, 'none', 'feed', 0.8, 0.1);
  IF result->>'duplicate' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Duplicate %', result; END IF;
  result := ads_track_impression(gen_random_uuid(), first_campaign, first_art, viewer, viewer, 'none', 'feed', 0.8, 0.1);
  IF result->>'reason' IS DISTINCT FROM 'frequency_cap' THEN RAISE EXCEPTION 'Frequency %', result; END IF;
  result := ads_track_impression(gen_random_uuid(), first_campaign, first_art, 'guest', null, 'none', 'feed', 0.8, 0);
  IF (result->>'charged')::numeric IS DISTINCT FROM 0.2 THEN RAISE EXCEPTION 'Daily limit %', result; END IF;
  result := ads_track_impression(gen_random_uuid(), first_campaign, first_art, 'another', null, 'none', 'feed', 0.8, 0);
  IF result->>'reason' IS DISTINCT FROM 'budget_exhausted' THEN RAISE EXCEPTION 'Extra charge %', result; END IF;

  UPDATE ad_accounts SET status = 'suspended' WHERE wallet_address = advertiser;
  result := ads_track_impression(gen_random_uuid(), second_campaign, second_art, viewer, viewer, 'none', 'feed', 0.8, 0.1);
  IF result->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Suspended account %', result; END IF;
  UPDATE ad_accounts SET status = 'active' WHERE wallet_address = advertiser;
  result := ads_track_impression(gen_random_uuid(), second_campaign, second_art, viewer, viewer, 'none', 'feed', 0.8, 0.1);
  IF (result->>'charged')::numeric IS DISTINCT FROM 0.25 THEN RAISE EXCEPTION 'Shared balance %', result; END IF;
  result := ads_track_impression(gen_random_uuid(), second_campaign, second_art, 'guest', null, 'none', 'feed', 0.8, 0);
  IF result->>'reason' IS DISTINCT FROM 'insufficient_balance' THEN RAISE EXCEPTION 'Empty balance %', result; END IF;
  IF (SELECT balance_usd FROM ad_accounts WHERE wallet_address = advertiser) IS DISTINCT FROM 0
     OR (SELECT total_spent_usd FROM ad_accounts WHERE wallet_address = advertiser) IS DISTINCT FROM 1.25
     OR (SELECT sum(spend_usd) FROM ad_daily_stats WHERE campaign_id IN (first_campaign, second_campaign)) IS DISTINCT FROM 1.25
     OR (SELECT sum(price_usd) FROM ad_events WHERE campaign_id IN (first_campaign, second_campaign)) IS DISTINCT FROM 1.25
     OR (SELECT total_earned_usd FROM ad_earnings WHERE wallet_address = viewer) IS DISTINCT FROM 0.2 THEN
    RAISE EXCEPTION 'Charges and earnings do not match';
  END IF;

  -- The second campaign spent $0.25. Only $0.75 can be charged after a deposit.
  UPDATE ad_accounts SET balance_usd = 1, total_deposited_usd = 2.25 WHERE wallet_address = advertiser;
  UPDATE ad_campaigns SET total_budget_usd = 1 WHERE id = second_campaign;
  result := ads_track_impression(gen_random_uuid(), second_campaign, second_art, 'guest', null, 'none', 'feed', 0.8, 0);
  IF (result->>'charged')::numeric IS DISTINCT FROM 0.75
     OR (SELECT status FROM ad_campaigns WHERE id = second_campaign) IS DISTINCT FROM 'completed'
     OR (SELECT spent_usd FROM ad_campaigns WHERE id = second_campaign) IS DISTINCT FROM 1
     OR (SELECT balance_usd FROM ad_accounts WHERE wallet_address = advertiser) IS DISTINCT FROM 0.25
     OR (SELECT count(*) FROM ad_events WHERE campaign_id IN (first_campaign, second_campaign)) <> 4 THEN
    RAISE EXCEPTION 'Lifetime budget %', result;
  END IF;
END;
$$;
ROLLBACK;
