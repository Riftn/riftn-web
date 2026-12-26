-- Project files, messages and versions already cascade. Retain the listing
-- as a non-playable reference for historical payments and creator rewards.
create or replace function public.clear_deleted_builder_game()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.miniapp_apps
     set arcade_at = null,
         status = case when status = 'suspended' then status else 'pending' end,
         updated_at = now()
   where id = old.miniapp_app_id
     and source = 'dehub'
     and lower(owner_wallet) = lower(old.wallet)
     and not exists (
       select 1 from public.builder_projects where miniapp_app_id = old.miniapp_app_id
     );

  if found then
    delete from public.miniapp_opens where app_id = old.miniapp_app_id;
    delete from public.miniapp_scores where app_id = old.miniapp_app_id;
  end if;
  return old;
end;
$$;

revoke all on function public.clear_deleted_builder_game() from public;
drop trigger if exists clear_deleted_builder_game on public.builder_projects;
create trigger clear_deleted_builder_game
after delete on public.builder_projects
for each row when (old.miniapp_app_id is not null)
execute function public.clear_deleted_builder_game();
