-- Shipped requests show which model built them, next to a brain icon.
--
-- feature_requests.shipped_model holds the label. Whoever marks a row Shipped
-- can set it in the same update; when they don't (the board's Mark Shipped
-- button), it takes the current default from feature_request_build_defaults.
-- Moving a row back out of Shipped clears it, so a re-ship records again.
-- Only the board owners (or server-side SQL) can change it.
-- NOTE: git-pushed migrations don't reliably auto-apply; run against prod via SQL.

ALTER TABLE public.feature_requests ADD COLUMN IF NOT EXISTS shipped_model text;

CREATE TABLE IF NOT EXISTS public.feature_request_build_defaults (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  shipped_model text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.feature_request_build_defaults ENABLE ROW LEVEL SECURITY;
INSERT INTO public.feature_request_build_defaults (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Read through a definer function: the defaults table has no public policies.
CREATE OR REPLACE FUNCTION public.feature_request_default_model()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT NULLIF(btrim(shipped_model), '') FROM public.feature_request_build_defaults WHERE id = 1;
$$;
REVOKE ALL ON FUNCTION public.feature_request_default_model() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.feature_request_default_model() TO anon, authenticated;

-- Not a definer function: it reads current_user like guard_feature_request_status.
CREATE OR REPLACE FUNCTION public.feature_request_shipped_model()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_was boolean := OLD.status IN ('shipped', 'completed');
  v_is boolean := NEW.status IN ('shipped', 'completed');
BEGIN
  IF current_user IN ('anon', 'authenticated')
     AND NOT public.is_feature_request_status_editor() THEN
    NEW.shipped_model := OLD.shipped_model;
    RETURN NEW;
  END IF;

  IF NOT v_is THEN
    NEW.shipped_model := NULL;
  ELSIF NOT v_was AND NEW.shipped_model IS NOT DISTINCT FROM OLD.shipped_model THEN
    NEW.shipped_model := COALESCE(public.feature_request_default_model(), NEW.shipped_model);
  END IF;
  NEW.shipped_model := NULLIF(left(btrim(COALESCE(NEW.shipped_model, '')), 40), '');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS feature_request_shipped_model ON public.feature_requests;
CREATE TRIGGER feature_request_shipped_model
  BEFORE UPDATE ON public.feature_requests
  FOR EACH ROW EXECUTE FUNCTION public.feature_request_shipped_model();

NOTIFY pgrst, 'reload schema';
