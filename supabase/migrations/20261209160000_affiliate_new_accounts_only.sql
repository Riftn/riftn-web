-- A referral is a new account that joined through the link. Someone who
-- already runs an affiliate link is an existing member, so clicking another
-- person's link must not count them as that person's join, and two people
-- can never be each other's referrer.
CREATE OR REPLACE FUNCTION public.attribute_affiliate_referral(p_code text, p_sub_id text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
                WHERE lower(owner_address) = who AND created_at < now() - interval '48 hours') THEN
    RETURN;
  END IF;
  SELECT lower(owner_address) INTO secondary FROM public.affiliate_referrals WHERE referred_address = parent;
  IF secondary = who THEN RETURN; END IF;
  INSERT INTO public.affiliate_referrals(code,owner_address,referred_address,l2_owner_address,source)
    VALUES (code_value,parent,who,secondary,'dehub.io')
    ON CONFLICT (referred_address) DO NOTHING RETURNING id INTO referral;
  -- Only the successful first attribution can set a tag. Retrying or arriving
  -- from another outreach link never relabels a previous signup.
  IF referral IS NOT NULL AND sub_value ~ '^[A-Za-z0-9_.-]{1,64}$' THEN
    INSERT INTO public.affiliate_sub_referrals(referral_id,owner_address,sub_id)
      VALUES (referral,parent,sub_value);
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.attribute_affiliate_referral(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.attribute_affiliate_referral(text,text) TO anon, authenticated;

-- Rows taken out of affiliate_referrals by a data fix are kept here so they
-- can be put back. Service role only.
CREATE TABLE IF NOT EXISTS public.affiliate_referrals_removed (
  id uuid PRIMARY KEY,
  code text,
  owner_address text,
  referred_address text,
  l2_owner_address text,
  source text,
  created_at timestamptz,
  sub_id text,
  reason text NOT NULL,
  removed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.affiliate_referrals_removed ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.affiliate_referrals_removed FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.affiliate_referrals_removed TO service_role;
