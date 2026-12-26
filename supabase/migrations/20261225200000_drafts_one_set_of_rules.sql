-- Drafts: one set of rules for writing
--
-- The live table also carried an older pair of write rules that looked at the
-- login only. Rules add up, so those two go and 20261225160000 decides who may
-- write a draft. Reading and deleting your own rows by login stays.
DROP POLICY IF EXISTS "Users insert own drafts" ON public.post_drafts;
DROP POLICY IF EXISTS "Users update own drafts" ON public.post_drafts;
