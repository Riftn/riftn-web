-- Sellers set "Most per person" on their own giveaway right after making it.
-- The column arrived without the grant, so every capped giveaway was refused.
GRANT UPDATE (max_per_person) ON public.fraction_listings TO anon, authenticated;
