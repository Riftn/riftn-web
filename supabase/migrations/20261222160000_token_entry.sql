-- Paid groups, channels and events, paid from the in-app Tokens balance.
--
-- The app server moves the Tokens to the owner. This side never trusts the
-- caller about that: it asks the server's public receipt for the signed-in
-- wallet and records the entry only when the server says it was paid. No secret
-- is involved. chain_id 0 marks a payment that did not happen on a chain.

CREATE TABLE IF NOT EXISTS public.token_entry_checks (
  kind         text NOT NULL CHECK (kind IN ('community', 'event')),
  target_id    uuid NOT NULL,
  wallet       text NOT NULL,
  request_id   bigint,
  requested_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, target_id, wallet)
);
ALTER TABLE public.token_entry_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.token_entry_checks FROM PUBLIC, anon, authenticated;

-- The server takes payments for entry only once this answers.
CREATE OR REPLACE FUNCTION public.token_entry_ready() RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION public.token_entry_ready() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.token_entry_ready() TO anon, authenticated;

-- 'paid' once the server confirms, 'pending' while it is being asked, 'none'
-- when it answered that this wallet has not paid. Safe to call again and again.
CREATE OR REPLACE FUNCTION public.token_entry_confirm(p_kind text, p_target uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  caller text := lower(nullif(public.get_signed_request_wallet_address(), ''));
  c      public.token_entry_checks;
  resp   record;
  body   jsonb;
  unpaid boolean := false;
BEGIN
  IF caller IS NULL OR caller !~ '^0x[0-9a-f]{40}$' THEN
    RAISE EXCEPTION 'sign_in_required' USING ERRCODE = '42501';
  END IF;
  IF p_kind = 'community' THEN
    IF NOT EXISTS (SELECT FROM public.communities WHERE id = p_target) THEN
      RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
    END IF;
    IF public.community_entry_paid(p_target, caller) THEN
      RETURN '{"status":"paid"}';
    END IF;
  ELSIF p_kind = 'event' THEN
    IF NOT EXISTS (SELECT FROM public.community_events WHERE id = p_target) THEN
      RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
    END IF;
    IF EXISTS (SELECT FROM public.event_gate_payments
                WHERE event_id = p_target AND lower(payer_wallet_address) = caller AND verified_at IS NOT NULL) THEN
      RETURN '{"status":"paid"}';
    END IF;
  ELSE
    RAISE EXCEPTION 'bad_kind' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.token_entry_checks (kind, target_id, wallet) VALUES (p_kind, p_target, caller)
  ON CONFLICT DO NOTHING;
  SELECT * INTO STRICT c FROM public.token_entry_checks
   WHERE kind = p_kind AND target_id = p_target AND wallet = caller FOR UPDATE;

  IF c.request_id IS NOT NULL THEN
    SELECT status_code, content INTO resp FROM net._http_response WHERE id = c.request_id;
    IF FOUND THEN
      BEGIN
        body := CASE WHEN resp.status_code = 200 THEN resp.content::jsonb END;
      EXCEPTION WHEN invalid_text_representation THEN
        body := NULL;
      END;
      IF body->>'paid' = 'true' AND body->>'kind' = p_kind AND body->>'id' = p_target::text
         AND lower(body->>'from') = caller AND body->>'receipt' ~ '^0x[0-9a-f]{64}$' THEN
        IF p_kind = 'community' THEN
          INSERT INTO public.community_entry_payments (community_id, wallet_address, chain_id, tx_hash, amount, status)
          VALUES (p_target, caller, 0, body->>'receipt', (body->>'amount')::numeric, 'paid')
          ON CONFLICT DO NOTHING;
        ELSE
          INSERT INTO public.event_gate_payments
            (event_id, payer_wallet_address, creator_wallet_address, amount, tx_hash, chain_id, log_index, verified_at)
          VALUES (p_target, caller, lower(body->>'to'), (body->>'amount')::numeric, body->>'receipt', 0, 0, now())
          ON CONFLICT DO NOTHING;
        END IF;
        DELETE FROM public.token_entry_checks WHERE kind = p_kind AND target_id = p_target AND wallet = caller;
        RETURN jsonb_build_object('status', 'paid', 'amount', (body->>'amount')::numeric);
      END IF;
      unpaid := body->>'paid' = 'false';
    END IF;
  END IF;

  -- Ask, or ask again once the last answer is in or has had long enough.
  IF c.request_id IS NULL OR body IS NOT NULL OR c.requested_at < now() - interval '6 seconds' THEN
    IF c.request_id IS NULL OR c.requested_at < now() - interval '1 second' THEN
      UPDATE public.token_entry_checks
         SET requested_at = now(),
             request_id = net.http_get(
               url := 'https://api.dehub.io/api/app-tokens/entry-receipt?kind=' || p_kind
                      || '&id=' || p_target::text || '&wallet=' || caller,
               timeout_milliseconds := 5000)
       WHERE kind = p_kind AND target_id = p_target AND wallet = caller;
    END IF;
  END IF;
  RETURN jsonb_build_object('status', CASE WHEN unpaid THEN 'none' ELSE 'pending' END);
END;
$$;
REVOKE ALL ON FUNCTION public.token_entry_confirm(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.token_entry_confirm(text, uuid) TO anon, authenticated;

-- An event confirmation used to depend on a chain log. Token payments all carry
-- log 0 of chain 0 with their own receipt, so the existing unique indexes still
-- stop a second entry for one person and a second use of one receipt.
