-- Tell the reviewer about a new ad, and the advertiser what was decided.
--
-- Only the ads functions read this. The API asks for the untold rows once a
-- minute and sends the alerts.

create table if not exists public.ad_notices (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null,
  kind text not null check (kind in ('submitted', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  told_at timestamptz
);
alter table public.ad_notices enable row level security;
revoke all on public.ad_notices from anon, authenticated;
create index if not exists ad_notices_untold_idx on public.ad_notices (created_at) where told_at is null;

create or replace function public.ads_note_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  before text := case when tg_op = 'UPDATE' then old.status else 'draft' end;
  what text;
begin
  what := case
    when new.status = 'pending_review' and before <> 'pending_review' then 'submitted'
    when new.status = 'active' and before = 'pending_review' then 'approved'
    when new.status = 'rejected' and before = 'pending_review' then 'rejected'
  end;
  if what is not null then
    -- Pulling an ad back and sending it again is one alert, not two.
    delete from public.ad_notices where campaign_id = new.id and told_at is null;
    insert into public.ad_notices (campaign_id, kind) values (new.id, what);
  end if;
  return null;
end;
$$;

drop trigger if exists ad_campaigns_note_review on public.ad_campaigns;
create trigger ad_campaigns_note_review
  after insert or update of status on public.ad_campaigns
  for each row execute function public.ads_note_review();

notify pgrst, 'reload schema';
