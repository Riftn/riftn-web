-- Reserve the maximum tariff before contacting the provider. Keep ambiguous
-- outcomes charged against both caps. Only audited, unexpired EUR rates qualify.
create table public.sms_price_ceiling (
  prefix text primary key check (prefix ~ '^[1-9][0-9]{0,14}$'),
  cents integer not null check (cents between 1 and 100),
  valid_until timestamptz not null,
  restricted boolean not null default true
);
create table public.sms_control (
  singleton boolean primary key default true check (singleton),
  salt bytea not null default extensions.gen_random_bytes(32),
  paused boolean not null default false
);
insert into public.sms_control default values;
create table public.sms_reservations (
  id uuid primary key default gen_random_uuid(),
  reserved_at timestamptz not null,
  kind text not null check (kind in ('login','notification','hook')),
  cents integer not null check (cents between 1 and 100),
  destination bytea not null,
  device bytea,
  network bytea,
  proof bytea unique,
  link_ticket uuid unique,
  link_expires timestamptz,
  failures integer not null default 0,
  verified boolean not null default false
);
create index sms_reservations_time on public.sms_reservations(reserved_at);
alter table public.sms_control enable row level security;
alter table public.sms_price_ceiling enable row level security;
alter table public.sms_reservations enable row level security;
revoke all on public.sms_control, public.sms_price_ceiling, public.sms_reservations from public, anon, authenticated;

create function public.reserve_sms_send(p_kind text, p_phone text, p_device text, p_ip text, p_proof text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  ctl public.sms_control%rowtype;
  rate public.sms_price_ceiling%rowtype;
  ts timestamptz;
  midnight timestamptz;
  month_start timestamptz;
  dest bytea;
  dev bytea;
  net bytea;
  proof_hash bytea;
  digits text := substr(p_phone,2);
begin
  if p_kind is null or p_kind not in ('login','notification','hook')
    or p_phone is null or p_phone !~ '^\+[1-9][0-9]{6,14}$' then return 'invalid'; end if;
  -- Serialize all senders across edge isolates, including at the window boundary.
  select * into ctl from public.sms_control where singleton for update;
  if not found or ctl.paused then return 'paused'; end if;
  ts := clock_timestamp();
  midnight := date_trunc('day', ts, 'UTC');
  month_start := date_trunc('month', ts, 'UTC');
  select * into rate from public.sms_price_ceiling where starts_with(digits,prefix)
    order by length(prefix) desc limit 1;
  if not found or rate.valid_until <= ts + interval '1 minute' then return 'unpriced'; end if;
  if (rate.restricted or rate.cents > 10) and not exists (
    select 1 from auth.users u where u.phone=digits and u.phone_confirmed_at is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= ts)
  ) then return 'restricted'; end if;
  dest := extensions.hmac(convert_to('tel:'||digits,'UTF8'),ctl.salt,'sha256');
  if p_kind <> 'notification' then
    if p_kind='login' then
      if coalesce(p_device,'') !~ '^[a-f0-9-]{36}$' or coalesce(p_ip,'') in ('','unknown')
        or length(p_ip)>64 or coalesce(length(p_proof),0) not between 1 and 2048 then return 'invalid'; end if;
      dev := extensions.hmac(convert_to('device:'||p_device,'UTF8'),ctl.salt,'sha256');
      net := extensions.hmac(convert_to('ip:'||host(p_ip::inet),'UTF8'),ctl.salt,'sha256');
      proof_hash := extensions.digest(p_proof,'sha256');
      if exists(select from public.sms_reservations r where r.proof=proof_hash) then return 'replay'; end if;
      if (select count(distinct r.destination) from public.sms_reservations r
          where r.reserved_at>=midnight and r.device=dev and r.destination<>dest)>=3 then return 'device'; end if;
      if (select count(*) from public.sms_reservations r where r.network=net
          and r.reserved_at>ts-interval '10 minutes')>=3
        or (select count(*) from public.sms_reservations r where r.network=net and r.reserved_at>=midnight)>=8
        then return 'network'; end if;
    else
      -- The native hook has no interactive challenge. Keep it closed.
      return 'unsupported';
    end if;
    if exists(select from public.sms_reservations r where r.destination=dest
        and r.kind='login' and r.reserved_at>ts-interval '90 seconds') then return 'cooldown'; end if;
    if (select count(*) from public.sms_reservations r where r.kind='login'
        and not r.verified and r.reserved_at > ts-interval '30 minutes'
        and (r.failures>=5 or r.reserved_at<=ts-interval '5 minutes')
        and (r.network=net or r.device=dev or r.destination=dest))>=2 then return 'failures'; end if;
  end if;
  -- Stop even distributed traffic on a burst of unconverted login attempts.
  if (select count(*) from public.sms_reservations r where r.kind='login'
      and not r.verified and r.reserved_at>ts-interval '30 minutes')>=5 then return 'circuit'; end if;
  if (select coalesce(sum(r.cents),0) from public.sms_reservations r where r.reserved_at>=midnight)+rate.cents>100
    or (select coalesce(sum(r.cents),0) from public.sms_reservations r where r.reserved_at>=month_start)+rate.cents>1000
    then return 'budget'; end if;
  delete from public.sms_reservations where reserved_at<ts-interval '35 days';
  insert into public.sms_reservations(reserved_at,kind,cents,destination,device,network,proof)
    values(ts,p_kind,rate.cents,dest,dev,net,proof_hash);
  return 'reserved';
end;
$$;

create function public.consume_guarded_phone_otp(p_phone text, p_code_hash text, p_max_attempts integer)
returns table(valid boolean, reason text, link_ticket uuid) language plpgsql security definer set search_path = '' as $$
declare
  ok boolean;
  why text;
  ticket uuid;
  dest bytea;
begin
  select c.valid,c.reason into ok,why from public.consume_phone_otp(p_phone,p_code_hash,p_max_attempts) c;
  select extensions.hmac(convert_to('tel:'||substr(p_phone,2),'UTF8'),salt,'sha256') into dest from public.sms_control;
  if ok or why='mismatch' then
    update public.sms_reservations r set verified=ok,failures=r.failures+(not ok)::integer,
      link_ticket=case when ok then gen_random_uuid() end,
      link_expires=case when ok then now()+interval '3 minutes' end
      where r.id=(select s.id from public.sms_reservations s where s.destination=dest
        and s.kind='login' and not s.verified and s.reserved_at>now()-interval '6 minutes'
        order by s.reserved_at desc limit 1)
      returning r.link_ticket into ticket;
  end if;
  return query select ok,why,ticket;
end;
$$;
-- A fresh phone verification plus the same signed-in account is required.
create function public.take_phone_passkey_ticket(p_ticket uuid,p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.sms_reservations r set link_ticket=null,link_expires=null
    from public.sms_control c, auth.users u
    where c.singleton and u.id=p_user and u.phone_confirmed_at is not null
      and r.link_ticket=p_ticket and r.verified and r.link_expires>clock_timestamp()
      and r.destination=extensions.hmac(convert_to('tel:'||ltrim(u.phone,'+'),'UTF8'),c.salt,'sha256');
  return found;
end;
$$;
revoke execute on function public.take_phone_passkey_ticket(uuid,uuid) from public,anon,authenticated;
grant execute on function public.take_phone_passkey_ticket(uuid,uuid) to service_role;
revoke execute on function public.reserve_sms_send(text,text,text,text,text),
  public.consume_guarded_phone_otp(text,text,integer) from public,anon,authenticated;
grant execute on function public.reserve_sms_send(text,text,text,text,text),
  public.consume_guarded_phone_otp(text,text,integer) to service_role;
