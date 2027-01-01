-- A creator can cap how many fractions one person claims from a free giveaway.
ALTER TABLE public.fraction_listings
  ADD COLUMN IF NOT EXISTS max_per_person integer CHECK (max_per_person IS NULL OR max_per_person > 0);

CREATE OR REPLACE FUNCTION public.check_giveaway_max()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  cap integer;
  taken bigint;
BEGIN
  IF NEW.listing_id IS NULL OR COALESCE(NEW.price_per_fraction, 0) <> 0 THEN RETURN NEW; END IF;
  -- Locked, so two claims sent at once are counted one after the other.
  SELECT max_per_person INTO cap FROM public.fraction_listings WHERE id = NEW.listing_id FOR UPDATE;
  IF cap IS NULL THEN RETURN NEW; END IF;
  SELECT COALESCE(sum(quantity), 0) INTO taken FROM public.fraction_trades
   WHERE listing_id = NEW.listing_id AND lower(buyer_address) = lower(NEW.buyer_address)
     AND status NOT IN ('declined', 'cancelled');
  IF taken + NEW.quantity > cap THEN RAISE EXCEPTION 'giveaway_max_per_person'; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.check_giveaway_max() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS check_giveaway_max ON public.fraction_trades;
CREATE TRIGGER check_giveaway_max BEFORE INSERT ON public.fraction_trades
  FOR EACH ROW EXECUTE FUNCTION public.check_giveaway_max();
