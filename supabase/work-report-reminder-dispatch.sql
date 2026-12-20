-- One in-app notification + push per member per work-report cycle.
-- Push is sent by the existing notifications insert trigger.

create or replace function public.current_work_report_cycle_key(now_ts timestamptz default now())
returns text
language plpgsql
stable
set search_path to public
as $$
declare
  d date := (now_ts at time zone 'Europe/Prague')::date;
  iso_week int;
begin
  while extract(dow from d) <> 5 loop
    d := d - 1;
  end loop;
  iso_week := to_char(d, 'IW')::int;
  while iso_week % 2 <> 0 loop
    d := d - 7;
    iso_week := to_char(d, 'IW')::int;
  end loop;
  return to_char(d, 'YYYY-MM-DD');
end;
$$;

create unique index if not exists notifications_work_report_reminder_once
  on public.notifications (user_target, ref_id)
  where type = 'work_report_reminder';

create or replace function public.enqueue_work_report_reminders()
returns integer
language plpgsql
security definer
set search_path to public
as $$
declare
  cycle_key text := public.current_work_report_cycle_key();
  cycle_start timestamptz;
  inserted integer := 0;
begin
  -- Shared production database: do not fan out until the feature is released.
  if not public.feature_is_released('work_reports') then
    return 0;
  end if;

  cycle_start := (cycle_key || ' 00:00:00')::timestamp at time zone 'Europe/Prague';
  if now() < cycle_start then
    return 0;
  end if;

  insert into public.notifications (type, title, body, user_target, ref_id, push_only)
  select
    'work_report_reminder',
    'Připomínka: pracovní report',
    'Je čas poslat pracovní report za aktuální cyklus.',
    p.id,
    cycle_key,
    false
  from public.profiles p
  where not exists (
    select 1
    from public.work_reports wr
    where wr.author_id = p.id
      and wr.created_at >= cycle_start
  )
  on conflict (user_target, ref_id) where type = 'work_report_reminder' do nothing;

  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

revoke all on function public.current_work_report_cycle_key(timestamptz) from public;
revoke all on function public.enqueue_work_report_reminders() from public;
revoke all on function public.current_work_report_cycle_key(timestamptz) from anon;
revoke all on function public.enqueue_work_report_reminders() from anon;
grant execute on function public.enqueue_work_report_reminders() to authenticated;
grant execute on function public.enqueue_work_report_reminders() to service_role;

create extension if not exists pg_cron with schema extensions;

do $$
declare
  existing_job bigint;
begin
  select jobid into existing_job
  from cron.job
  where jobname = 'work-report-cycle-reminders';
  if existing_job is not null then
    perform cron.unschedule(existing_job);
  end if;

  perform cron.schedule(
    'work-report-cycle-reminders',
    '0 6 * * *',
    'select public.enqueue_work_report_reminders()'
  );
end;
$$;
