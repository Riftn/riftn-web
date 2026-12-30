-- When @assistant's reply on a request tags "@someone", tell that person.
--
-- A mention row is normally written by the client of whoever posted the
-- comment (src/lib/build-mentions.ts). Assistant replies are written on the
-- server, so nobody wrote one: a tagged person only heard about it if they
-- posted the request or the comment being answered.
--
-- There is no username table here, so a handle is matched against the people
-- already in that request: its poster and everyone who commented. A name that
-- belongs to nobody there is ignored.
--
-- A separate trigger, so notify_feature_request_comment() stays as it is.
-- Everyone that function already tells (poster, author of the comment being
-- answered, board watchers) is skipped, so nobody gets two rows for one reply.
-- Private requests send nothing, the same rule the client follows.
--
-- Idempotent: safe to run again.

CREATE OR REPLACE FUNCTION public.notify_assistant_request_mentions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.custom_notifications (
    recipient_address, actor_address, actor_username, actor_avatar,
    type, content, reference_id, reference_title, reference_comment_id
  )
  WITH handles AS (
    -- Same handle shape as the clients: not inside an email, a link or another
    -- word, and a trailing "." or "-" belongs to the sentence.
    SELECT handle, min(ord) AS ord
    FROM (
      SELECT lower(regexp_replace(m.hit[1], '[.-]+$', '')) AS handle, m.ord
      FROM regexp_matches(NEW.content, '(?<![[:alnum:]_@/])@([a-z0-9_][a-z0-9_.-]{0,29})', 'gi')
        WITH ORDINALITY AS m(hit, ord)
    ) found
    WHERE handle <> ''
    GROUP BY handle
    ORDER BY min(ord)
    LIMIT 5
  ), people AS (
    -- A name can change hands, so the latest person to use it here wins.
    SELECT DISTINCT ON (lower(p.username)) lower(p.username) AS handle, lower(p.wallet) AS wallet
    FROM (
      SELECT fr.author_username AS username, fr.author_wallet_address AS wallet, fr.created_at
      FROM public.feature_requests fr
      WHERE fr.id = NEW.feature_request_id
      UNION ALL
      SELECT c.username, c.wallet_address, c.created_at
      FROM public.feature_request_comments c
      WHERE c.feature_request_id = NEW.feature_request_id
    ) p
    WHERE COALESCE(p.username, '') <> ''
    ORDER BY lower(p.username), p.created_at DESC
  )
  SELECT DISTINCT ON (people.wallet)
    people.wallet, NEW.wallet_address, NEW.username, NEW.avatar,
    'feature_request_mention', LEFT(NEW.content, 100), fr.id::text, fr.title, NEW.id::text
  FROM handles
  JOIN people ON people.handle = handles.handle
  JOIN public.feature_requests fr ON fr.id = NEW.feature_request_id
  LEFT JOIN public.feature_request_comments parent ON parent.id = NEW.parent_id
  WHERE NOT fr.is_private
    AND people.wallet <> lower(NEW.wallet_address)
    AND people.wallet <> lower(fr.author_wallet_address)
    AND people.wallet IS DISTINCT FROM lower(parent.wallet_address)
    AND people.wallet NOT IN (
      SELECT lower(w.wallet) FROM unnest(public.feature_request_watcher_wallets()) AS w(wallet)
    );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- A bell row must never stop a reply from being posted.
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_assistant_request_mentions() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_assistant_request_mentions ON public.feature_request_comments;
CREATE TRIGGER on_assistant_request_mentions
  AFTER INSERT ON public.feature_request_comments
  FOR EACH ROW
  WHEN (lower(NEW.wallet_address) = '0xea0fe14398b96f3ae97f222a6cf0f933c1ccf61c')
  EXECUTE FUNCTION public.notify_assistant_request_mentions();
