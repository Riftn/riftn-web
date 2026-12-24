-- Ads Manager: A/B tests and ads balance paid from the app token balance.
--
-- An advertiser may only switch a test on or off. When the test began and which
-- version won are written by ads-serve, so nobody can pick their own winner.

alter table public.ad_campaigns
  add column if not exists ab_test boolean not null default false,
  add column if not exists ab_started_at timestamptz,
  add column if not exists ab_winner_id uuid;

grant insert (ab_test), update (ab_test) on public.ad_campaigns to authenticated, anon;

-- Turning a test on again starts it afresh.
create or replace function public.ads_ab_restart()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.ab_test is distinct from old.ab_test then
    new.ab_started_at := null;
    new.ab_winner_id := null;
  end if;
  return new;
end;
$$;

drop trigger if exists ad_campaigns_ab_restart on public.ad_campaigns;
create trigger ad_campaigns_ab_restart
  before update of ab_test on public.ad_campaigns
  for each row execute function public.ads_ab_restart();

-- Top-ups paid with in-app tokens are not on a chain.
alter table public.ad_payments drop constraint if exists ad_payments_chain_check;
alter table public.ad_payments add constraint ad_payments_chain_check check (chain in ('Base', 'BNB', 'App'));

notify pgrst, 'reload schema';
