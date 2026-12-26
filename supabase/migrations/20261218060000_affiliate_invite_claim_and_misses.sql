-- Invite codes must never be lost.
--
-- 1. One shared check (affiliate_try_attribute) that says WHY a referral was
--    or was not written, instead of returning silently.
-- 2. affiliate_attribution_misses: one row per (wallet, code, reason) whenever
--    a new member had an invite code but no referral was written. Written by
--    the server check itself and by clients that held a code but skipped the
--    call (session failed, account created before the link, and so on).
--    Service role only.
-- 3. claim_affiliate_invite_code: a new member with no referral can type the
--    code themselves during their first 7 days.

CREATE TABLE IF NOT EXISTS public.affiliate_attribution_misses (
  wallet_address text NOT NULL,
  code text NOT NULL,
  reason text NOT NULL,
  platform text,
  account_joined_at timestamptz,
  hits integer NOT NULL DEFAULT 1,
  first_at timestamptz NOT NULL DEFAULT now(),
  last_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (wallet_address, code, reason)
);
ALTER TABLE public.affiliate_attribution_misses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.affiliate_attribution_misses FROM anon, authenticated;
CREATE INDEX IF NOT EXISTS affiliate_attribution_misses_last_at_idx
  ON public.affiliate_attribution_misses (last_at DESC);

-- Keep a miss only for accounts up to 7 days old (or not seen yet): an older
-- member tapping someone's link is a visitor, not a lost join.
CREATE OR REPLACE FUNCTION public.affiliate_log_miss(p_wallet text, p_code text, p_reason text, p_platform text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  who text := lower(btrim(p_wallet));
  code_value text := upper(btrim(p_code));
  joined timestamptz;
BEGIN
  IF who IS NULL OR who !~ '^0x[a-f0-9]{40}$' OR code_value !~ '^[A-Z0-9_-]{3,40}$'
     OR p_reason !~ '^[a-z_]{2,40}$' THEN RETURN; END IF;
  SELECT least(coalesce(joined_at, first_seen_at), first_seen_at) INTO joined
    FROM public.new_members WHERE lower(wallet_address) = who LIMIT 1;
  IF joined IS NOT NULL AND joined < now() - interval '7 days' THEN RETURN; END IF;
  INSERT INTO public.affiliate_attribution_misses (wallet_address, code, reason, platform, account_joined_at)
    VALUES (who, code_value, p_reason, left(nullif(btrim(p_platform), ''), 20), joined)
  ON CONFLICT (wallet_address, code, reason) DO UPDATE
    SET hits = affiliate_attribution_misses.hits + 1, last_at = now(),
        platform = coalesce(excluded.platform, affiliate_attribution_misses.platform),
        account_joined_at = coalesce(excluded.account_joined_at, affiliate_attribution_misses.account_joined_at);
END;
$function$;
REVOKE ALL ON FUNCTION public.affiliate_log_miss(text, text, text, text) FROM PUBLIC, anon, authenticated;

-- Returns 'ok' when a referral row was written, otherwise the reason it was not.
CREATE OR REPLACE FUNCTION public.affiliate_try_attribute(
  p_who text, p_code text, p_sub_id text, p_window interval, p_source text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  who text := lower(p_who);
  parent text;
  secondary text;
  existing text;
  referral uuid;
  joined timestamptz;
  code_value text := upper(btrim(p_code));
  sub_value text := nullif(btrim(p_sub_id), '');
BEGIN
  IF who IS NULL OR who !~ '^0x[a-f0-9]{40}$' THEN RETURN 'not_signed_in'; END IF;
  SELECT upper(code) INTO existing FROM public.affiliate_referrals WHERE referred_address = who;
  IF existing IS NOT NULL THEN
    RETURN CASE WHEN existing = code_value THEN 'already_this_code' ELSE 'already_referred' END;
  END IF;
  SELECT lower(owner_address) INTO parent FROM public.affiliate_codes WHERE code = code_value AND active;
  IF parent IS NULL THEN RETURN 'unknown_code'; END IF;
  IF parent = who THEN RETURN 'own_code'; END IF;
  SELECT least(coalesce(joined_at, first_seen_at), first_seen_at) INTO joined
    FROM public.new_members WHERE lower(wallet_address) = who LIMIT 1;
  IF joined IS NOT NULL AND joined < now() - p_window THEN RETURN 'account_too_old'; END IF;
  IF EXISTS (SELECT 1 FROM public.affiliate_referrals WHERE lower(owner_address) = who)
     OR EXISTS (SELECT 1 FROM public.affiliate_codes
                WHERE lower(owner_address) = who AND created_at < now() - p_window) THEN
    RETURN 'existing_affiliate';
  END IF;
  SELECT lower(owner_address) INTO secondary FROM public.affiliate_referrals WHERE referred_address = parent;
  IF secondary = who THEN RETURN 'loop'; END IF;
  INSERT INTO public.affiliate_referrals(code,owner_address,referred_address,l2_owner_address,source)
    VALUES (code_value,parent,who,secondary,p_source)
    ON CONFLICT (referred_address) DO NOTHING RETURNING id INTO referral;
  IF referral IS NULL THEN RETURN 'already_referred'; END IF;
  IF sub_value ~ '^[A-Za-z0-9_.-]{1,64}$' THEN
    INSERT INTO public.affiliate_sub_referrals(referral_id,owner_address,sub_id)
      VALUES (referral,parent,sub_value);
  END IF;
  RETURN 'ok';
END;
$function$;
REVOKE ALL ON FUNCTION public.affiliate_try_attribute(text, text, text, interval, text) FROM PUBLIC, anon, authenticated;

-- Automatic path (invite link on the device). Same rules as before (48 h),
-- same signature so older web and app builds keep working, and every miss
-- is now logged.
CREATE OR REPLACE FUNCTION public.attribute_affiliate_referral(p_code text, p_sub_id text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  who text := public.affiliate_wallet();
  result text;
BEGIN
  IF who IS NULL OR who !~ '^0x[a-f0-9]{40}$' THEN RAISE EXCEPTION 'Sign in to attribute a referral'; END IF;
  result := public.affiliate_try_attribute(who, p_code, p_sub_id, interval '48 hours', 'dehub.io');
  IF result NOT IN ('ok', 'already_this_code', 'own_code') THEN
    PERFORM public.affiliate_log_miss(who, p_code, 'server_' || result, NULL);
  END IF;
END;
$function$;

-- Typed by the new member. 7 day window, needs a known account.
CREATE OR REPLACE FUNCTION public.claim_affiliate_invite_code(p_code text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  who text := public.affiliate_wallet();
  raw text := upper(btrim(coalesce(p_code, '')));
  code_value text;
BEGIN
  IF who IS NULL OR who !~ '^0x[a-f0-9]{40}$' THEN RETURN 'not_signed_in'; END IF;
  -- Accept a pasted link (riftn.com/r/CODE, ?ref=CODE) as well as the code.
  code_value := coalesce(substring(raw FROM '/R/([A-Z0-9_-]{3,40})'),
                         substring(raw FROM '[?&]REF=([A-Z0-9_-]{3,40})'), raw);
  IF code_value !~ '^[A-Z0-9_-]{3,40}$' THEN RETURN 'unknown_code'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.new_members WHERE lower(wallet_address) = who) THEN
    RETURN 'account_unknown';
  END IF;
  RETURN public.affiliate_try_attribute(who, code_value, NULL, interval '7 days', 'invite_code');
END;
$function$;
GRANT EXECUTE ON FUNCTION public.claim_affiliate_invite_code(text) TO anon, authenticated;

-- Clients report a code they held but did not send (no session, account older
-- than the link, missing creation time). Bounded by the primary key.
CREATE OR REPLACE FUNCTION public.report_affiliate_miss(p_wallet text, p_code text, p_reason text, p_platform text DEFAULT NULL)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  who text := coalesce(public.affiliate_wallet(), lower(btrim(p_wallet)));
BEGIN
  IF p_reason NOT IN ('client_no_session', 'client_created_before_link', 'client_no_created_at', 'client_call_failed') THEN
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.affiliate_codes WHERE code = upper(btrim(p_code)) AND active) THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.affiliate_referrals WHERE referred_address = who) THEN RETURN; END IF;
  PERFORM public.affiliate_log_miss(who, p_code, p_reason, p_platform);
END;
$function$;
GRANT EXECUTE ON FUNCTION public.report_affiliate_miss(text, text, text, text) TO anon, authenticated;

-- What to look at: misses whose member still has no referral. A miss that a
-- later retry or the typed code fixed drops out on its own.
CREATE OR REPLACE VIEW public.affiliate_lost_codes AS
SELECT m.*, c.owner_address AS code_owner
FROM public.affiliate_attribution_misses m
LEFT JOIN public.affiliate_codes c ON c.code = m.code
WHERE NOT EXISTS (SELECT 1 FROM public.affiliate_referrals r WHERE r.referred_address = m.wallet_address);
REVOKE ALL ON public.affiliate_lost_codes FROM anon, authenticated;
