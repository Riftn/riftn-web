-- Rows people write themselves, checked against the wallet that signed in.
--
-- Same direction as 20261027160000 and 20261116130000: the wallet session is
-- the only proof of who is asking, and a browser may only fill in the fields
-- its own screens have. Amounts, reviews and payment steps come from the
-- server functions, which run as the service role and are not touched here.

-- ── Post drafts ────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view their own drafts" ON public.post_drafts;
DROP POLICY IF EXISTS "Users can create their own drafts" ON public.post_drafts;
DROP POLICY IF EXISTS "Users can update their own drafts" ON public.post_drafts;
DROP POLICY IF EXISTS "Users can delete their own drafts" ON public.post_drafts;
CREATE POLICY "Users can view their own drafts" ON public.post_drafts FOR SELECT TO anon, authenticated
USING ((SELECT public.get_signed_request_wallet_address()) <> ''
  AND lower(wallet_address) = (SELECT public.get_signed_request_wallet_address()));
CREATE POLICY "Users can create their own drafts" ON public.post_drafts FOR INSERT TO anon, authenticated
WITH CHECK ((SELECT public.get_signed_request_wallet_address()) <> ''
  AND lower(wallet_address) = (SELECT public.get_signed_request_wallet_address()));
CREATE POLICY "Users can update their own drafts" ON public.post_drafts FOR UPDATE TO anon, authenticated
USING ((SELECT public.get_signed_request_wallet_address()) <> ''
  AND lower(wallet_address) = (SELECT public.get_signed_request_wallet_address()))
WITH CHECK (lower(wallet_address) = (SELECT public.get_signed_request_wallet_address()));
CREATE POLICY "Users can delete their own drafts" ON public.post_drafts FOR DELETE TO anon, authenticated
USING ((SELECT public.get_signed_request_wallet_address()) <> ''
  AND lower(wallet_address) = (SELECT public.get_signed_request_wallet_address()));

-- ── Display preferences: read back by their owner only ─────────────────────
DROP POLICY IF EXISTS "Anyone can view display preferences" ON public.user_display_preferences;
DROP POLICY IF EXISTS "Users can view own display preferences" ON public.user_display_preferences;
CREATE POLICY "Users can view own display preferences" ON public.user_display_preferences FOR SELECT TO anon, authenticated
USING ((SELECT public.get_signed_request_wallet_address()) <> ''
  AND lower(wallet_address) = (SELECT public.get_signed_request_wallet_address()));

-- ── Withdrawal history ─────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Clients record withdrawals only" ON public.staking_records;
CREATE POLICY "Clients record withdrawals only" ON public.staking_records FOR INSERT TO anon, authenticated
WITH CHECK (action = 'unstake' AND amount > 0 AND amount < 1e12 AND tx_hash ~* '^0x[0-9a-f]{64}$'
  AND (SELECT public.get_signed_request_wallet_address()) <> ''
  AND lower(wallet_address) = (SELECT public.get_signed_request_wallet_address()));

-- ── Invites: attribute_affiliate_referral and claim_affiliate_invite_code ──
-- write these rows, and they carry the rules for who counts as new.
DROP POLICY IF EXISTS "Referred can self-attribute" ON public.affiliate_referrals;

-- ── Testimonials arrive unreviewed ─────────────────────────────────────────
DROP POLICY IF EXISTS "Users can submit their own testimonial" ON public.user_testimonials;
CREATE POLICY "Users can submit their own testimonial" ON public.user_testimonials FOR INSERT TO anon, authenticated
WITH CHECK ((SELECT public.get_signed_request_wallet_address()) <> ''
  AND lower(wallet_address) = (SELECT public.get_signed_request_wallet_address())
  AND status = 'pending' AND reviewed_at IS NULL);

-- ── Soundboard: a sound is removed from its own folder ─────────────────────
DROP POLICY IF EXISTS "Users can delete their own sounds" ON storage.objects;
CREATE POLICY "Users can delete their own sounds" ON storage.objects FOR DELETE TO anon, authenticated
USING (bucket_id = 'soundboard-sounds'
  AND (SELECT public.get_signed_request_wallet_address()) <> ''
  AND split_part(name, '/', 1) = (SELECT public.get_signed_request_wallet_address()));

-- ── Shop orders: checkout writes them, people move the step ────────────────
DROP POLICY IF EXISTS "Buyers can create orders" ON public.store_orders;

CREATE OR REPLACE FUNCTION public.store_order_step_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  caller text;
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  IF (to_jsonb(NEW) - 'status' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at') THEN
    RAISE EXCEPTION 'Only the step of an order can be changed' USING ERRCODE = '42501';
  END IF;
  caller := public.get_signed_request_wallet_address();
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
    (caller = lower(OLD.seller_address)
      AND OLD.status IN ('pending', 'pending_verification', 'paid') AND NEW.status IN ('shipped', 'completed'))
    OR (caller IN (lower(OLD.seller_address), lower(OLD.buyer_address))
      AND OLD.status = 'shipped' AND NEW.status = 'completed')
  ) THEN
    RAISE EXCEPTION 'This order cannot move to that step' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS store_order_step_guard ON public.store_orders;
CREATE TRIGGER store_order_step_guard BEFORE UPDATE ON public.store_orders
FOR EACH ROW EXECUTE FUNCTION public.store_order_step_guard();

-- ── Shop reviews: the buyer writes the review, the seller writes the reply ─
CREATE OR REPLACE FUNCTION public.store_review_fields_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.seller_response := NULL;
    RETURN NEW;
  END IF;
  NEW.listing_id := OLD.listing_id;
  NEW.reviewer_address := OLD.reviewer_address;
  NEW.created_at := OLD.created_at;
  IF lower(OLD.reviewer_address) = public.get_signed_request_wallet_address() THEN
    NEW.seller_response := OLD.seller_response;
  ELSE
    NEW.rating := OLD.rating;
    NEW.comment := OLD.comment;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS store_review_fields_guard ON public.store_reviews;
CREATE TRIGGER store_review_fields_guard BEFORE INSERT OR UPDATE ON public.store_reviews
FOR EACH ROW EXECUTE FUNCTION public.store_review_fields_guard();

-- ── Ads: balances, spend and review results stay with the server ───────────
CREATE OR REPLACE FUNCTION public.ads_account_fields_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.balance_usd := 0;
    NEW.total_deposited_usd := 0;
    NEW.total_spent_usd := 0;
    NEW.status := 'active';
  ELSE
    NEW.wallet_address := OLD.wallet_address;
    NEW.balance_usd := OLD.balance_usd;
    NEW.total_deposited_usd := OLD.total_deposited_usd;
    NEW.total_spent_usd := OLD.total_spent_usd;
    NEW.status := OLD.status;
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ad_accounts_fields_guard ON public.ad_accounts;
CREATE TRIGGER ad_accounts_fields_guard BEFORE INSERT OR UPDATE ON public.ad_accounts
FOR EACH ROW EXECUTE FUNCTION public.ads_account_fields_guard();

-- The update rules for these two already exist (ads_campaign_guard and
-- ads_creative_guard). This adds the insert side, and what a reader sees of an
-- approved ad: its link stays, and a new still goes back to review.
CREATE OR REPLACE FUNCTION public.ads_campaign_fields_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.spent_usd := 0;
    NEW.approved_at := NULL;
    NEW.review_note := NULL;
    NEW.ab_started_at := NULL;
    NEW.ab_winner_id := NULL;
  ELSIF OLD.approved_at IS NOT NULL THEN
    NEW.cta_url := OLD.cta_url;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ad_campaigns_fields_guard ON public.ad_campaigns;
CREATE TRIGGER ad_campaigns_fields_guard BEFORE INSERT OR UPDATE ON public.ad_campaigns
FOR EACH ROW EXECUTE FUNCTION public.ads_campaign_fields_guard();

CREATE OR REPLACE FUNCTION public.ads_creative_fields_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' OR NEW.thumbnail_url IS DISTINCT FROM OLD.thumbnail_url THEN
    NEW.status := 'pending';
    NEW.review_note := NULL;
  END IF;
  RETURN NEW;
END $$;
-- Named to run after ad_creatives_guard, which puts the old status back first.
DROP TRIGGER IF EXISTS ad_creatives_review_fields ON public.ad_creatives;
CREATE TRIGGER ad_creatives_review_fields BEFORE INSERT OR UPDATE ON public.ad_creatives
FOR EACH ROW EXECUTE FUNCTION public.ads_creative_fields_guard();

-- ── Requests board: votes and replies are counted, not typed ───────────────
CREATE OR REPLACE FUNCTION public.feature_request_counts_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') OR public.is_feature_request_status_editor() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'open';
    NEW.status_note := NULL;
    NEW.shipped_url := NULL;
    NEW.shipped_model := NULL;
    NEW.vote_count := 0;
    NEW.comment_count := 0;
    NEW.created_at := now();
  ELSE
    NEW.author_wallet_address := OLD.author_wallet_address;
    NEW.shipped_url := OLD.shipped_url;
    NEW.vote_count := OLD.vote_count;
    NEW.comment_count := OLD.comment_count;
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS feature_request_counts_guard ON public.feature_requests;
CREATE TRIGGER feature_request_counts_guard BEFORE INSERT OR UPDATE ON public.feature_requests
FOR EACH ROW EXECUTE FUNCTION public.feature_request_counts_guard();

-- ── Event guests: a host answers a guest, never swaps one for another ──────
CREATE OR REPLACE FUNCTION public.event_rsvp_guest_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    NEW.event_id := OLD.event_id;
    NEW.wallet_address := OLD.wallet_address;
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS event_rsvp_guest_guard ON public.community_event_rsvps;
CREATE TRIGGER event_rsvp_guest_guard BEFORE UPDATE ON public.community_event_rsvps
FOR EACH ROW EXECUTE FUNCTION public.event_rsvp_guest_guard();

-- ── Paid groups: the entry payment comes from the person joining ───────────
CREATE OR REPLACE FUNCTION public.community_entry_check(_community_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  caller  TEXT := nullif(public.get_signed_request_wallet_address(), '');
  c       public.communities;
  p       public.community_entry_payments;
  resp    RECORD;
  body    JSONB;
  payer_topic TEXT;
  owner_topic TEXT;
  token   TEXT;
  paid    NUMERIC := 0;
  lg      JSONB;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'sign_in_required' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO c FROM public.communities WHERE id = _community_id;
  IF NOT FOUND OR coalesce(c.entry_price, 0) <= 0 THEN
    RETURN jsonb_build_object('status', 'free');
  END IF;
  IF public.community_entry_paid(_community_id, caller) THEN
    RETURN jsonb_build_object('status', 'paid');
  END IF;

  SELECT * INTO p FROM public.community_entry_payments
   WHERE community_id = _community_id AND wallet_address = caller
   ORDER BY id DESC LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'none');
  END IF;
  IF p.status = 'failed' THEN
    RETURN jsonb_build_object('status', 'failed');
  END IF;

  SELECT status_code, content INTO resp FROM net._http_response WHERE id = p.net_request_id;
  IF NOT FOUND THEN
    IF p.created_at < now() - interval '30 seconds' THEN
      UPDATE public.community_entry_payments SET status = 'failed' WHERE id = p.id;
      RETURN jsonb_build_object('status', 'failed');
    END IF;
    RETURN jsonb_build_object('status', 'pending');
  END IF;

  BEGIN
    body := resp.content::jsonb;
  EXCEPTION WHEN others THEN
    body := NULL;
  END;
  IF resp.status_code IS DISTINCT FROM 200 OR body IS NULL OR body ? 'error' THEN
    UPDATE public.community_entry_payments SET status = 'failed' WHERE id = p.id;
    RETURN jsonb_build_object('status', 'failed');
  END IF;

  -- Not mined yet: the node answers null. Ask again.
  IF body->'result' IS NULL OR jsonb_typeof(body->'result') = 'null' THEN
    IF p.created_at < now() - interval '3 minutes' THEN
      UPDATE public.community_entry_payments SET status = 'failed' WHERE id = p.id;
      RETURN jsonb_build_object('status', 'failed');
    END IF;
    UPDATE public.community_entry_payments
       SET net_request_id = net.http_post(
             url     := public.holder_gate_rpc_url(p.chain_id),
             headers := '{"Content-Type":"application/json"}'::jsonb,
             body    := jsonb_build_object('jsonrpc', '2.0', 'id', 1, 'method', 'eth_getTransactionReceipt',
                                           'params', jsonb_build_array(p.tx_hash)),
             timeout_milliseconds := 8000)
     WHERE id = p.id;
    RETURN jsonb_build_object('status', 'pending');
  END IF;

  IF body->'result'->>'status' IS DISTINCT FROM '0x1' THEN
    UPDATE public.community_entry_payments SET status = 'failed' WHERE id = p.id;
    RETURN jsonb_build_object('status', 'failed');
  END IF;

  token := public.community_entry_token(p.chain_id);
  payer_topic := '0x' || lpad(substr(caller, 3), 64, '0');
  owner_topic := '0x' || lpad(substr(lower(c.creator_wallet_address), 3), 64, '0');
  FOR lg IN SELECT * FROM jsonb_array_elements(coalesce(body->'result'->'logs', '[]'::jsonb)) LOOP
    IF lower(lg->>'address') = token
       AND lower(lg->'topics'->>0) = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
       AND lower(lg->'topics'->>1) = payer_topic
       AND lower(lg->'topics'->>2) = owner_topic THEN
      paid := paid + coalesce(public.holder_gate_hex_to_numeric(lg->>'data'), 0) / power(10::numeric, 18);
    END IF;
  END LOOP;

  IF paid + 0.000001 < c.entry_price THEN
    UPDATE public.community_entry_payments SET status = 'failed', amount = paid WHERE id = p.id;
    RETURN jsonb_build_object('status', 'failed', 'amount', paid);
  END IF;

  BEGIN
    UPDATE public.community_entry_payments SET status = 'paid', amount = paid WHERE id = p.id;
  EXCEPTION WHEN unique_violation THEN
    UPDATE public.community_entry_payments SET status = 'failed', amount = paid WHERE id = p.id;
    RETURN jsonb_build_object('status', 'failed', 'reason', 'tx_already_used');
  END;
  RETURN jsonb_build_object('status', 'paid', 'amount', paid);
END;
$$;

NOTIFY pgrst, 'reload schema';
