-- A response belongs to the signed wallet, just like the existing read policy.
ALTER POLICY "Anyone can insert survey responses" ON public.user_feedback_surveys
WITH CHECK (
  (SELECT public.get_signed_request_wallet_address()) <> ''
  AND lower(wallet_address) = (SELECT public.get_signed_request_wallet_address())
);
