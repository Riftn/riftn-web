-- Telegram as an extra way into an existing sign-in (Settings > Ways to sign in).
--
-- A Telegram sign-up has its own auth user, found by its tg<id> mailbox. An
-- account that signed up another way and then links Telegram needs the id
-- pointed at the user it already has, which is what one row here does.
--
-- Written and read only by edge functions under the service role.
create table if not exists public.login_telegram_links (
  telegram_id text primary key check (telegram_id ~ '^[0-9]{1,20}$'),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  username text,
  linked_at timestamptz not null default now()
);
alter table public.login_telegram_links enable row level security;
revoke all on public.login_telegram_links from public, anon, authenticated;
grant select, insert, update, delete on public.login_telegram_links to service_role;
