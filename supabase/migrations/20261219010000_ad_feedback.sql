-- Only the submit and inbox functions are exposed. A response never stores
-- a wallet, IP, user ID, session token or an advertiser supplied by the caller.
create table public.ad_feedback (
  id bigint generated always as identity primary key,
  receipt bytea not null unique,
  campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  creative_id uuid not null references public.ad_creatives(id) on delete cascade,
  placement text not null check (placement in ('feed','support')),
  reaction text not null check (reaction in ('useful','irrelevant','repeated','unclear')),
  note text check (char_length(note) <= 240),
  day date not null default (now() at time zone 'UTC')::date
);
create index ad_feedback_campaign_idx on public.ad_feedback(campaign_id, day desc, id desc);

-- Reports are a separate moderation queue. Advertisers never receive them.
create table public.ad_moderation_reports (
  id bigint generated always as identity primary key,
  receipt bytea not null unique,
  campaign_id uuid not null,
  creative_id uuid not null,
  detail text not null check (char_length(detail) between 1 and 240),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
alter table public.ad_feedback enable row level security;
alter table public.ad_moderation_reports enable row level security;
revoke all on public.ad_feedback, public.ad_moderation_reports from public, anon, authenticated;
grant select, update on public.ad_moderation_reports to service_role;

create function public.submit_ad_feedback(p_serve uuid, p_reaction text, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  campaign uuid;
  creative uuid;
  placement_name text;
  viewer text;
  signer text := nullif(lower(public.get_request_wallet_address()), '');
  comment_text text := nullif(btrim(p_note, E' \t\r\n'), '');
  dedupe bytea := sha256(convert_to(p_serve::text, 'UTF8'));
begin
  if p_serve is null or p_reaction is null or p_reaction not in
    ('useful','irrelevant','repeated','unclear','report') or char_length(p_note) > 240
    or (p_reaction = 'report' and comment_text is null) then
    raise exception 'Invalid response' using errcode = '22023';
  end if;
  -- A support session exists before credit. Feedback must never cause a
  -- billing beacon, a click or an early creator payment.
  select s.campaign_id, s.creative_id, s.viewer_wallet, 'support'
    into campaign, creative, viewer, placement_name
    from public.ad_creator_support_sessions s
    where s.id = p_serve and s.created_at > now() - interval '24 hours';
  if not found then
    select e.campaign_id, e.creative_id, e.viewer_wallet, 'feed'
      into campaign, creative, viewer, placement_name
      from public.ad_events e
      where e.serve_id = p_serve and e.event_type = 'impression'
        and e.created_at > now() - interval '24 hours';
  end if;
  if campaign is null or creative is null or
     (nullif(viewer,'') is not null and lower(viewer) is distinct from signer) then
    return 'unavailable';
  end if;
  if p_reaction = 'report' then
    insert into public.ad_moderation_reports (receipt,campaign_id,creative_id,detail)
      values (dedupe,campaign,creative,comment_text) on conflict (receipt) do nothing;
  else
    insert into public.ad_feedback (receipt,campaign_id,creative_id,placement,reaction,note)
      values (dedupe,campaign,creative,placement_name,p_reaction,comment_text)
      on conflict (receipt) do nothing;
  end if;
  if not found then return 'duplicate'; end if;
  return 'sent';
end;
$$;

-- Date-level responses and campaign-scoped aggregates only. The caller
-- cannot select an owner or join a comment back to a serve receipt.
create function public.ad_feedback_inbox(p_campaign uuid default null, p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  owner_wallet text := nullif(lower(public.get_request_wallet_address()), '');
  today date := (now() at time zone 'UTC')::date;
  output jsonb;
begin
  if owner_wallet is null then raise exception 'Sign in required' using errcode='42501'; end if;
  with owned as (
    select id,name from public.ad_campaigns
    where lower(wallet_address)=owner_wallet and (p_campaign is null or id=p_campaign)
  ), daily as (
    select f.day, f.reaction, count(*) as responses
    from public.ad_feedback f join owned c on c.id=f.campaign_id
    where f.day between today-6 and today group by f.day, f.reaction
  ), performance as (
    select s.day, sum(s.impressions) impressions, sum(s.clicks) clicks, sum(s.spend_usd) spend_usd
    from public.ad_daily_stats s join owned c on c.id=s.campaign_id
    where s.day between today-6 and today group by s.day
  ), notes as (
    select f.id, c.name as campaign, a.headline, f.reaction, f.note, f.day, f.placement
    from public.ad_feedback f join owned c on c.id=f.campaign_id
    join public.ad_creatives a on a.id=f.creative_id and a.campaign_id=c.id
    where p_before is null or f.id < p_before order by f.id desc limit 21
  )
  select jsonb_build_object(
    'performance',coalesce((select jsonb_agg(p) from performance p),'[]'::jsonb),
    'daily',coalesce((select jsonb_agg(d) from daily d),'[]'::jsonb),
    'notes',coalesce((select jsonb_agg(n order by n.id desc) from
        (select * from notes order by id desc limit 20) n),'[]'::jsonb),
    'more',(select count(*)>20 from notes)
  ) into output;
  return output;
end;
$$;

revoke all on function public.submit_ad_feedback(uuid,text,text) from public;
revoke all on function public.ad_feedback_inbox(uuid,bigint) from public;
grant execute on function public.submit_ad_feedback(uuid,text,text) to anon, authenticated;
grant execute on function public.ad_feedback_inbox(uuid,bigint) to anon, authenticated;
notify pgrst, 'reload schema';
