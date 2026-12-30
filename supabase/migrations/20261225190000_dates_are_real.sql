-- Dates are real, and when a row was made is written here
-- ======================================================
-- 'infinity' and the year 20000 are fine as a timestamp and no date at all in a
-- browser: a screen that draws one fails, and with it the list it sits in. And a
-- row dated years ahead would stay on top of every "newest first" list.
--
-- Only rows a browser or the app writes itself are looked at. Functions and
-- server jobs that run with their own role go straight through. Safe to run twice.

create or replace function public.is_real_date(at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select at is null or (at >= '2000-01-01'::timestamptz and at <= now() + interval '20 years');
$$;

-- When a row was made: now, and then never again. The chats have this already.
create or replace function public.keep_made_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('role', true), '') in ('anon', 'authenticated') then
    new.created_at := case when tg_op = 'INSERT' then now() else old.created_at end;
  end if;
  return new;
end;
$$;

do $$
declare
  list text;
begin
  foreach list in array array[
    'audio_spaces', 'live_costreams', 'community_events', 'communities',
    'feature_requests', 'feature_request_comments', 'governance_comments', 'user_testimonials',
    'work_jobs', 'work_applications', 'work_application_comments', 'work_submissions', 'work_reviews',
    'stores', 'store_listings', 'store_reviews', 'fraction_listings', 'fraction_offers',
    'launchpad_tokens', 'launchpad_trades', 'dex_pool_orders', 'dex_pool_trades',
    'user_characters', 'user_skills', 'custom_voices', 'arcade_submissions', 'custom_notifications',
    'ad_accounts', 'ad_campaigns', 'ad_creatives', 'ppv_purchases', 'staking_records'
  ] loop
    if to_regclass('public.' || list) is null then continue; end if;
    execute format('drop trigger if exists zz_made_at on public.%I', list);
    execute format(
      'create trigger zz_made_at before insert or update on public.%I for each row execute function public.keep_made_at()',
      list);
  end loop;
end;
$$;

-- An event starts and ends on days a calendar has.
create or replace function public.event_dates_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('role', true), '') in ('anon', 'authenticated')
     and not (public.is_real_date(new.starts_at) and public.is_real_date(new.ends_at)) then
    raise exception 'Pick a real date' using errcode = '22008';
  end if;
  return new;
end;
$$;

drop trigger if exists zz_event_dates on public.community_events;
create trigger zz_event_dates before insert or update on public.community_events
  for each row execute function public.event_dates_guard();

-- A Stage is planned for a real day. The other times come from the host's own
-- clock, so a phone with a wrong one gets the right time instead of an error.
create or replace function public.stage_dates_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('role', true), '') not in ('anon', 'authenticated') then
    return new;
  end if;
  if not public.is_real_date(new.scheduled_at) then
    raise exception 'Pick a real date' using errcode = '22008';
  end if;
  if not public.is_real_date(new.started_at) then new.started_at := now(); end if;
  if not public.is_real_date(new.ended_at) then new.ended_at := now(); end if;
  if not public.is_real_date(new.last_speech_at) then new.last_speech_at := now(); end if;
  return new;
end;
$$;

drop trigger if exists zz_stage_dates on public.audio_spaces;
create trigger zz_stage_dates before insert or update on public.audio_spaces
  for each row execute function public.stage_dates_guard();

-- A new bounty starts with nobody in it and no boost. Later changes to those
-- are already the server's alone.
create or replace function public.bounty_dates_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('role', true), '') not in ('anon', 'authenticated') then
    return new;
  end if;
  if not public.is_real_date(new.deadline) then
    raise exception 'Pick a real date' using errcode = '22008';
  end if;
  if tg_op = 'INSERT' then
    new.boost_expires_at := null;
    new.view_count := 0;
    new.application_count := 0;
    new.submission_count := 0;
  end if;
  return new;
end;
$$;

drop trigger if exists zz_bounty_dates on public.work_jobs;
create trigger zz_bounty_dates before insert or update on public.work_jobs
  for each row execute function public.bounty_dates_guard();
