-- Every new vote is signed with the voter's wallet. The signature and the
-- exact words signed are kept beside the vote so anyone can check it.
-- Votes cast before this stay as they are, with no signature.
ALTER TABLE public.governance_votes
  ADD COLUMN IF NOT EXISTS signature text,
  ADD COLUMN IF NOT EXISTS signed_message text,
  ADD COLUMN IF NOT EXISTS signed_at timestamptz;

ALTER TABLE public.dao_proposal_votes
  ADD COLUMN IF NOT EXISTS signature text,
  ADD COLUMN IF NOT EXISTS signed_message text,
  ADD COLUMN IF NOT EXISTS signed_at timestamptz;

NOTIFY pgrst, 'reload schema';
