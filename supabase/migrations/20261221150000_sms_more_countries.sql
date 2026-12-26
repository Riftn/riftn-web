-- Phone sign-in codes were refused for every country outside the first 12
-- priced prefixes ("not available for this country yet"). Price the countries
-- real members sign in from. Anything over 10 cents (or marked restricted)
-- only texts numbers that already belong to a confirmed account, so new
-- sign-ups from pumping-prone ranges stay closed while members get back in.
insert into public.sms_price_ceiling (prefix, cents, restricted, valid_until) values
  ('30', 8, false, '2027-03-20'), ('41', 8, false, '2027-03-20'), ('43', 10, false, '2027-03-20'),
  ('45', 6, false, '2027-03-20'), ('46', 6, false, '2027-03-20'), ('47', 7, false, '2027-03-20'),
  ('48', 5, false, '2027-03-20'), ('52', 6, false, '2027-03-20'), ('55', 6, false, '2027-03-20'),
  ('61', 5, false, '2027-03-20'), ('64', 9, false, '2027-03-20'), ('81', 9, false, '2027-03-20'),
  ('358', 9, false, '2027-03-20'), ('386', 9, false, '2027-03-20'), ('420', 6, false, '2027-03-20'),
  ('971', 8, false, '2027-03-20'),
  ('20', 25, true, '2027-03-20'), ('63', 20, true, '2027-03-20'), ('84', 15, true, '2027-03-20'),
  ('91', 12, true, '2027-03-20'), ('92', 30, true, '2027-03-20'), ('212', 25, true, '2027-03-20'),
  ('213', 30, true, '2027-03-20'), ('216', 30, true, '2027-03-20'), ('961', 20, true, '2027-03-20'),
  ('962', 25, true, '2027-03-20'), ('965', 12, true, '2027-03-20'), ('966', 12, true, '2027-03-20'),
  ('968', 15, true, '2027-03-20'), ('973', 12, true, '2027-03-20'), ('974', 10, true, '2027-03-20'),
  ('977', 20, true, '2027-03-20')
on conflict (prefix) do nothing;
