-- A work report can be changed only until the next cycle starts.

create or replace function public.work_report_in_open_cycle(p_created_at timestamptz)
returns boolean
language sql
stable
security definer
set search_path to public
as $$
  select p_created_at >= (
    (public.current_work_report_cycle_key() || ' 00:00:00')::timestamp
    at time zone 'Europe/Prague'
  );
$$;

create or replace function public.work_report_row_is_editable(p_report_id uuid)
returns boolean
language sql
stable
security definer
set search_path to public
as $$
  select exists (
    select 1
    from public.work_reports w
    where w.id = p_report_id
      and public.work_report_in_open_cycle(w.created_at)
  );
$$;

revoke all on function public.work_report_in_open_cycle(timestamptz) from public;
revoke all on function public.work_report_row_is_editable(uuid) from public;
revoke all on function public.work_report_in_open_cycle(timestamptz) from anon;
revoke all on function public.work_report_row_is_editable(uuid) from anon;
grant execute on function public.work_report_in_open_cycle(timestamptz) to authenticated;
grant execute on function public.work_report_row_is_editable(uuid) to authenticated;

drop policy if exists work_reports_update on public.work_reports;
create policy work_reports_update
  on public.work_reports
  for update
  using (
    ((author_id = auth.uid()) or public.is_portal_admin())
    and public.work_report_row_is_editable(id)
  )
  with check (
    ((author_id = auth.uid()) or public.is_portal_admin())
    and public.work_report_row_is_editable(id)
  );

drop policy if exists work_report_recipients_insert on public.work_report_recipients;
create policy work_report_recipients_insert
  on public.work_report_recipients
  for insert
  with check (
    public.is_work_report_author(report_id)
    and public.work_report_row_is_editable(report_id)
  );
