-- Requests 7af71159: when a request is marked Shipped with a short note on
-- what was done, the poster wants that as a reply from @assistant on the
-- request, not as a line of text on the card. So the note becomes an
-- @assistant comment (which notifies the poster like any reply) and is then
-- cleared from the card. Queued and Not feasible notes stay on the card.
--
-- If @assistant already replied in the last 30 minutes (someone wrote the
-- reply by hand), no second reply is added.

CREATE OR REPLACE FUNCTION public.feature_request_shipped_note_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_note text := btrim(COALESCE(NEW.status_note, ''));
  v_assistant constant text := '0xea0fe14398b96f3ae97f222a6cf0f933c1ccf61c';
BEGIN
  IF NEW.status NOT IN ('shipped', 'completed') OR v_note = '' THEN
    RETURN NEW;
  END IF;
  IF NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.status_note IS NOT DISTINCT FROM OLD.status_note THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.feature_request_comments c
    WHERE c.feature_request_id = NEW.id
      AND lower(c.wallet_address) = v_assistant
      AND c.created_at > now() - interval '30 minutes'
  ) THEN
    INSERT INTO public.feature_request_comments
      (feature_request_id, parent_id, wallet_address, username, avatar, content)
    VALUES (
      NEW.id,
      NULL,
      v_assistant,
      'assistant',
      'avatars/' || v_assistant || '.jpg',
      CASE WHEN COALESCE(btrim(NEW.author_username), '') <> ''
        THEN '@' || btrim(NEW.author_username) || ' ' || v_note
        ELSE v_note
      END
    );
  END IF;

  UPDATE public.feature_requests SET status_note = NULL WHERE id = NEW.id;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- A failed reply must never block marking the request Shipped.
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.feature_request_shipped_note_reply() FROM PUBLIC;

DROP TRIGGER IF EXISTS feature_request_shipped_note_reply ON public.feature_requests;
CREATE TRIGGER feature_request_shipped_note_reply
  AFTER UPDATE OF status, status_note ON public.feature_requests
  FOR EACH ROW
  WHEN (NEW.status IN ('shipped', 'completed') AND NEW.status_note IS NOT NULL)
  EXECUTE FUNCTION public.feature_request_shipped_note_reply();
