# PostgreSQL isolationtester input for a disposable database with the ad migrations.
# Each permutation starts with one cent. The second view must wait for the first
# commit and see the debit, even when it targets a different campaign.

setup
{
  CREATE TABLE ad_race_fixture AS
    SELECT '0x' || replace(gen_random_uuid()::text, '-', '') || '12345678' AS owner_wallet,
           '0x' || replace(gen_random_uuid()::text, '-', '') || '87654321' AS viewer,
           gen_random_uuid() AS first_id, gen_random_uuid() AS second_id,
           gen_random_uuid() AS first_art, gen_random_uuid() AS second_art;

  INSERT INTO ad_accounts(wallet_address, balance_usd, total_deposited_usd)
    SELECT owner_wallet, 0.01, 0.01 FROM ad_race_fixture;
  INSERT INTO ad_campaigns(id, wallet_address, name, status, daily_budget_usd, total_budget_usd)
    SELECT first_id, owner_wallet, 'First', 'active', 1, 2 FROM ad_race_fixture
    UNION ALL SELECT second_id, owner_wallet, 'Second', 'active', 1, 2 FROM ad_race_fixture;
  INSERT INTO ad_creatives(id, campaign_id, wallet_address, kind, headline, status)
    SELECT first_art, first_id, owner_wallet, 'text', 'First', 'approved' FROM ad_race_fixture
    UNION ALL SELECT second_art, second_id, owner_wallet, 'text', 'Second', 'approved' FROM ad_race_fixture;

  CREATE FUNCTION ad_race_charge(other_campaign boolean, should_pay boolean)
  RETURNS void LANGUAGE plpgsql AS $$
  DECLARE result jsonb;
  BEGIN
    SELECT ads_track_impression(gen_random_uuid(),
        CASE WHEN other_campaign THEN second_id ELSE first_id END,
        CASE WHEN other_campaign THEN second_art ELSE first_art END,
        viewer, viewer, 'none', 'feed', 0.01, 0.005)
      INTO STRICT result FROM ad_race_fixture;
    IF should_pay THEN
      IF (result->>'charged')::numeric IS DISTINCT FROM 0.01 THEN
        RAISE EXCEPTION 'Missing first charge %', result;
      END IF;
    ELSIF result->>'reason' IS DISTINCT FROM 'insufficient_balance' THEN
      RAISE EXCEPTION 'Second view did not observe the debit %', result;
    END IF;
  END;
  $$;
}

teardown
{
  DROP FUNCTION ad_race_charge(boolean, boolean);
  DELETE FROM ad_events USING ad_race_fixture WHERE campaign_id IN (first_id, second_id);
  DELETE FROM ad_frequency USING ad_race_fixture WHERE campaign_id IN (first_id, second_id);
  DELETE FROM ad_daily_stats USING ad_race_fixture WHERE campaign_id IN (first_id, second_id);
  DELETE FROM ad_creatives USING ad_race_fixture WHERE campaign_id IN (first_id, second_id);
  DELETE FROM ad_campaigns USING ad_race_fixture WHERE id IN (first_id, second_id);
  DELETE FROM ad_accounts USING ad_race_fixture WHERE wallet_address = owner_wallet;
  DELETE FROM ad_earnings USING ad_race_fixture WHERE wallet_address = viewer;
  DROP TABLE ad_race_fixture;
}

session "first"
step "debit" { BEGIN; SELECT ad_race_charge(false, true); }
step "settle" { COMMIT; }
step "reconcile"
{
  DO $$
  DECLARE f ad_race_fixture%ROWTYPE;
  BEGIN
    SELECT * INTO STRICT f FROM ad_race_fixture;
    IF NOT EXISTS (SELECT 1 FROM ad_accounts WHERE wallet_address = f.owner_wallet
                   AND balance_usd = 0 AND total_spent_usd = 0.01)
       OR (SELECT sum(spent_usd) FROM ad_campaigns WHERE wallet_address = f.owner_wallet) IS DISTINCT FROM 0.01
       OR (SELECT count(*) FROM ad_events WHERE campaign_id IN (f.first_id, f.second_id)) <> 1
       OR (SELECT sum(impressions) FROM ad_frequency WHERE campaign_id IN (f.first_id, f.second_id)) IS DISTINCT FROM 1
       OR (SELECT sum(spend_usd) FROM ad_daily_stats WHERE campaign_id IN (f.first_id, f.second_id)) IS DISTINCT FROM 0.01
       OR (SELECT total_earned_usd FROM ad_earnings WHERE wallet_address = f.viewer) IS DISTINCT FROM 0.005 THEN
      RAISE EXCEPTION 'Concurrent views did not reconcile';
    END IF;
  END;
  $$;
}

session "second"
step "same" { SELECT ad_race_charge(false, false); }
step "other" { SELECT ad_race_charge(true, false); }

permutation "debit" "same" "settle" "reconcile"
permutation "debit" "other" "settle" "reconcile"
