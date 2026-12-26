-- Only brand-new accounts count as affiliate joins, checked on the server.
-- The web and app already skip accounts older than the invite, but old app
-- bundles and cached web builds still called this RPC for existing members
-- (6 rows since 2026-12-09). new_members.joined_at is the account's real
-- creation time, so refuse anyone who joined (or was first seen) over 48 h ago.
CREATE OR REPLACE FUNCTION public.attribute_affiliate_referral(p_code text, p_sub_id text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  who text := public.affiliate_wallet();
  parent text;
  secondary text;
  referral uuid;
  code_value text := upper(btrim(p_code));
  sub_value text := nullif(btrim(p_sub_id), '');
BEGIN
  IF who IS NULL OR who !~ '^0x[a-f0-9]{40}$' THEN RAISE EXCEPTION 'Sign in to attribute a referral'; END IF;
  SELECT lower(owner_address) INTO parent FROM public.affiliate_codes WHERE code = code_value AND active;
  IF parent IS NULL OR parent = who THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.affiliate_referrals WHERE lower(owner_address) = who)
     OR EXISTS (SELECT 1 FROM public.affiliate_codes
                WHERE lower(owner_address) = who AND created_at < now() - interval '48 hours')
     OR EXISTS (SELECT 1 FROM public.new_members
                WHERE lower(wallet_address) = who
                  AND least(coalesce(joined_at, first_seen_at), first_seen_at) < now() - interval '48 hours') THEN
    RETURN;
  END IF;
  SELECT lower(owner_address) INTO secondary FROM public.affiliate_referrals WHERE referred_address = parent;
  IF secondary = who THEN RETURN; END IF;
  INSERT INTO public.affiliate_referrals(code,owner_address,referred_address,l2_owner_address,source)
    VALUES (code_value,parent,who,secondary,'dehub.io')
    ON CONFLICT (referred_address) DO NOTHING RETURNING id INTO referral;
  IF referral IS NOT NULL AND sub_value ~ '^[A-Za-z0-9_.-]{1,64}$' THEN
    INSERT INTO public.affiliate_sub_referrals(referral_id,owner_address,sub_id)
      VALUES (referral,parent,sub_value);
  END IF;
END;
$function$;

-- Move the existing members credited since the last cleanup out of the counts.
WITH bad AS (
  SELECT r.* FROM public.affiliate_referrals r
  JOIN public.new_members m ON lower(m.wallet_address) = lower(r.referred_address)
  WHERE r.created_at >= '2026-12-09 15:50+00'
    AND least(coalesce(m.joined_at, m.first_seen_at), m.first_seen_at) < r.created_at - interval '48 hours'
), saved AS (
  INSERT INTO public.affiliate_referrals_removed
    (id, code, owner_address, referred_address, l2_owner_address, source, created_at, sub_id, reason, removed_at)
  SELECT b.id, b.code, b.owner_address, b.referred_address, b.l2_owner_address, b.source, b.created_at,
         (SELECT s.sub_id FROM public.affiliate_sub_referrals s WHERE s.referral_id = b.id LIMIT 1),
         'existing account (server age check 2026-12-10)', now()
  FROM bad b
  ON CONFLICT (id) DO NOTHING
  RETURNING id
)
DELETE FROM public.affiliate_referrals WHERE id IN (SELECT id FROM saved);

-- Second-level owners follow the rows that are left.
UPDATE public.affiliate_referrals r
SET l2_owner_address = p.owner_address
FROM (SELECT r2.id, (SELECT lower(x.owner_address) FROM public.affiliate_referrals x
                     WHERE x.referred_address = r2.owner_address) AS owner_address
      FROM public.affiliate_referrals r2) p
WHERE p.id = r.id AND r.l2_owner_address IS DISTINCT FROM p.owner_address;
