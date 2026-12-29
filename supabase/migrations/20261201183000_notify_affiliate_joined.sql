-- Tell an affiliate when someone joins with their invite link.
--
-- attribute_affiliate_referral() records the signup in affiliate_referrals and
-- nothing else, so the person who shared the link only found out by opening
-- their affiliate stats. One row in custom_notifications puts it in the bell
-- on web and in the app, and the API's notification relay pushes it.
--
-- reference_id carries the new member's address, which is what both apps open
-- (their profile) when the row or the push is tapped. The name is resolved on
-- the reader's side, since a brand new account often has no handle yet.

CREATE OR REPLACE FUNCTION public.notify_affiliate_joined()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.owner_address IS NULL OR NEW.referred_address IS NULL
     OR lower(NEW.owner_address) = lower(NEW.referred_address) THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.custom_notifications (
    recipient_address, actor_address, type, content, reference_id
  ) VALUES (
    lower(NEW.owner_address),
    lower(NEW.referred_address),
    'affiliate_joined',
    'joined Riftn with your invite link',
    lower(NEW.referred_address)
  );
  RETURN NEW;
EXCEPTION WHEN others THEN
  -- A notification must never cost the referral itself.
  RAISE WARNING 'notify_affiliate_joined: %', SQLERRM;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_notify_affiliate_joined ON public.affiliate_referrals;
CREATE TRIGGER trg_notify_affiliate_joined
  AFTER INSERT ON public.affiliate_referrals
  FOR EACH ROW EXECUTE FUNCTION public.notify_affiliate_joined();
