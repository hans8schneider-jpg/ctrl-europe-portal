-- The leaders UPDATE policy reads profiles under RLS. Combined with the
-- restrictive portal_member policy, every profile write recursed and blocked
-- status, last_seen and notification preference updates.
begin;

create function portal_private.can_update_member_as_leader(
  target_id uuid,
  target_bucket text,
  target_secondary_bucket text
) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles viewer
    where viewer.id = auth.uid()
      and viewer.id <> target_id
      and viewer.layer <> all (array['clen'::text, 'pozorovatel'::text])
      and (
        viewer.layer = any (array[
          'admin'::text, 'developer'::text, 'predsednictvo'::text,
          'zastupce_predsednictva'::text
        ])
        or (
          viewer.layer = 'vedouci'
          and (
            target_bucket = viewer.bucket
            or target_secondary_bucket = viewer.bucket
            or (
              viewer.secondary_bucket is not null
              and (
                target_bucket = viewer.secondary_bucket
                or target_secondary_bucket = viewer.secondary_bucket
              )
            )
          )
        )
      )
  );
$$;

revoke all on function portal_private.can_update_member_as_leader(uuid, text, text)
  from public, anon;
grant execute on function portal_private.can_update_member_as_leader(uuid, text, text)
  to authenticated, service_role;

drop policy if exists "Leaders can update member bucket role" on public.profiles;
create policy "Leaders can update member bucket role"
  on public.profiles for update to authenticated
  using ((select portal_private.can_update_member_as_leader(id, bucket, secondary_bucket)))
  with check ((select portal_private.can_update_member_as_leader(id, bucket, secondary_bucket)));

drop policy if exists profiles_insert_admin on public.profiles;
create policy profiles_insert_admin
  on public.profiles for insert to authenticated
  with check ((select public.is_portal_admin()));

notify pgrst, 'reload schema';
commit;
