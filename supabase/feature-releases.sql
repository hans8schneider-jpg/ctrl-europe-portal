-- Sdílená produkční databáze. Funkce z větve, která ještě není nasazená,
-- se sem zapíše jako released = false. Oznámení navázaná na takovou funkci
-- se při insertu zahodí, takže je neuvidí lidé na produkci.
--
-- Až funkce jde na produkci:
--   update public.feature_releases
--   set released = true, updated_at = now()
--   where key = 'work_reports';

create table if not exists public.feature_releases (
  key text primary key,
  released boolean not null default false,
  note text,
  updated_at timestamptz not null default now()
);

create table if not exists public.feature_notification_gates (
  notification_type text primary key,
  feature_key text not null references public.feature_releases (key)
);

alter table public.feature_releases enable row level security;
alter table public.feature_notification_gates enable row level security;

revoke all on table public.feature_releases from public, anon, authenticated;
revoke all on table public.feature_notification_gates from public, anon, authenticated;
grant select on table public.feature_releases to authenticated;
grant select on table public.feature_notification_gates to authenticated;

drop policy if exists feature_releases_select on public.feature_releases;
create policy feature_releases_select
  on public.feature_releases
  for select
  to authenticated
  using (true);

drop policy if exists feature_notification_gates_select on public.feature_notification_gates;
create policy feature_notification_gates_select
  on public.feature_notification_gates
  for select
  to authenticated
  using (true);

insert into public.feature_releases (key, released, note)
values (
  'work_reports',
  false,
  'Pracovní reporty. Připomínky k odevzdání se posílají až po nasazení na produkci.'
)
on conflict (key) do nothing;

insert into public.feature_notification_gates (notification_type, feature_key)
values ('work_report_reminder', 'work_reports')
on conflict (notification_type) do nothing;

create or replace function public.feature_is_released(p_key text)
returns boolean
language sql
stable
security definer
set search_path to public
as $$
  select coalesce(
    (select released from public.feature_releases where key = p_key),
    false
  );
$$;

revoke all on function public.feature_is_released(text) from public;
revoke all on function public.feature_is_released(text) from anon;
grant execute on function public.feature_is_released(text) to authenticated;
grant execute on function public.feature_is_released(text) to service_role;

create or replace function public.skip_unreleased_notification()
returns trigger
language plpgsql
security definer
set search_path to public
as $$
declare
  required_feature text;
begin
  select g.feature_key
  into required_feature
  from public.feature_notification_gates g
  where g.notification_type = new.type;

  if required_feature is not null
     and not public.feature_is_released(required_feature) then
    return null;
  end if;

  return new;
end;
$$;

revoke all on function public.skip_unreleased_notification() from public;
revoke all on function public.skip_unreleased_notification() from anon;
grant execute on function public.skip_unreleased_notification() to authenticated;
grant execute on function public.skip_unreleased_notification() to service_role;

drop trigger if exists notifications_skip_unreleased on public.notifications;
create trigger notifications_skip_unreleased
  before insert on public.notifications
  for each row
  execute function public.skip_unreleased_notification();
