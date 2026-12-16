-- Names stay in the app. This only exposes who submitted in the current cycle,
-- not the report text.

create or replace function public.work_report_cycle_submissions()
returns table (author_id uuid, submitted_at timestamptz)
language sql
stable
security definer
set search_path to public
as $$
  select distinct on (wr.author_id)
    wr.author_id,
    wr.created_at as submitted_at
  from public.work_reports wr
  where wr.created_at >= (
    (public.current_work_report_cycle_key() || ' 00:00:00')::timestamp
    at time zone 'Europe/Prague'
  )
    and (
      public.is_portal_admin()
      or wr.author_id = auth.uid()
    )
  order by wr.author_id, wr.created_at desc;
$$;

revoke all on function public.work_report_cycle_submissions() from public;
revoke all on function public.work_report_cycle_submissions() from anon;
grant execute on function public.work_report_cycle_submissions() to authenticated;
grant execute on function public.work_report_cycle_submissions() to service_role;
