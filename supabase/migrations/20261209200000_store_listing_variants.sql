-- Product options (size, colour, ...) for store listings, each with its own
-- price and stock. Shape: [{ "id": "a1b2", "label": "M / Red", "price": 25 | null, "stock": 4 | null }]
-- price null = the listing's price, stock null = unlimited.
ALTER TABLE public.store_listings ADD COLUMN IF NOT EXISTS variants jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.store_orders ADD COLUMN IF NOT EXISTS variant_id text;
ALTER TABLE public.store_orders ADD COLUMN IF NOT EXISTS variant_label text;

-- Atomic stock take for one option, the variant twin of decrement_listing_stock.
CREATE OR REPLACE FUNCTION public.decrement_listing_variant_stock(p_listing_id uuid, p_variant_id text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v jsonb;
  idx integer;
  remaining integer;
BEGIN
  SELECT variants INTO v FROM public.store_listings WHERE id = p_listing_id FOR UPDATE;
  IF v IS NULL THEN RAISE EXCEPTION 'listing_not_found'; END IF;

  SELECT (e.i - 1)::integer INTO idx
    FROM jsonb_array_elements(v) WITH ORDINALITY AS e(elem, i)
   WHERE e.elem->>'id' = p_variant_id
   LIMIT 1;
  IF idx IS NULL THEN RAISE EXCEPTION 'variant_not_found'; END IF;

  IF (v->idx->'stock') IS NULL OR jsonb_typeof(v->idx->'stock') = 'null' THEN
    RETURN NULL;
  END IF;

  remaining := (v->idx->>'stock')::integer;
  IF remaining <= 0 THEN RAISE EXCEPTION 'out_of_stock'; END IF;
  remaining := remaining - 1;

  UPDATE public.store_listings
     SET variants = jsonb_set(v, ARRAY[idx::text, 'stock'], to_jsonb(remaining))
   WHERE id = p_listing_id;
  RETURN remaining;
END;
$$;

REVOKE ALL ON FUNCTION public.decrement_listing_variant_stock(uuid, text) FROM PUBLIC, anon, authenticated;
